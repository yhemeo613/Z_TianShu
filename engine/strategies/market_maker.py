"""
USDT 永续合约做市策略（环境无关：demo/live 共用同一份代码）。
双面挂单：bid = mid * (1 - spread), ask = mid * (1 + spread)
mid 偏移超过 requote 阈值则撤单重挂；持仓超上限自动只做单边。
"""
import logging
from decimal import Decimal

from nautilus_trader.config import StrategyConfig
from nautilus_trader.model.enums import OrderSide
from nautilus_trader.model.identifiers import InstrumentId
from nautilus_trader.model.events import OrderFilled, OrderRejected, OrderCanceled
from nautilus_trader.model.objects import Price
from nautilus_trader.trading.strategy import Strategy

LIVE = logging.getLogger("okx-engine")


class UsdtSwapMarketMakerConfig(StrategyConfig, frozen=True):
    instrument_id: InstrumentId
    order_size: float = 0.01          # 每档下单量（币数量）
    spread_ratio: float = 0.0005      # 挂单价差比例（相对 mid）
    requote_threshold: float = 0.0002  # mid 偏移超过此比例才撤单重挂
    max_position: float = 0.05  # 单边净持仓上限（风控）


class UsdtSwapMarketMaker(Strategy):
    def __init__(self, config: UsdtSwapMarketMakerConfig) -> None:
        super().__init__(config)
        self.instrument = None
        self._iid = None
        self._bid_id = None   # 当前挂买单的 ClientOrderId
        self._ask_id = None   # 当前挂卖单的 ClientOrderId
        self._last_mid = None
        self._net_pos = 0.0   # 简化净持仓跟踪
        # 可选外部组件（由 run.py 注入；缺省 no-op）
        self.rate_guard = None
        self.metrics = None
        self.notifier = None

    # ---------- 生命周期 ----------
    def on_start(self) -> None:
        iid = self.config.instrument_id
        if isinstance(iid, str):
            iid = InstrumentId.from_str(iid)
        self.instrument = self.cache.instrument(iid)
        if self.instrument is None:
            self.log.error(f"找不到合约 {iid}")
            self.stop()
            return
        self._iid = iid
        LIVE.info(f"做市启动: {iid} size={self.config.order_size} spread={self.config.spread_ratio}")
        self.subscribe_quote_ticks(iid)

    def on_stop(self) -> None:
        self._cancel_both()
        self.log.info("做市策略已停止")

    # ---------- 行情驱动 ----------
    def on_quote_tick(self, tick) -> None:
        if tick.bid_price == 0 or tick.ask_price == 0:
            return
        mid = float((tick.bid_price + tick.ask_price) / 2)
        if self.metrics is not None:
            self.metrics.record_mid(mid)

        if self._last_mid is not None and self._bid_id is not None:
            drift = abs(mid - self._last_mid) / self._last_mid
            if drift < self.config.requote_threshold:
                return  # 偏移太小，不折腾

        self._last_mid = mid
        self._requote(mid)

    # ---------- 报价逻辑 ----------
    def _requote(self, mid: float) -> None:
        # 频率风控：令牌桶超限则跳过本轮 requote
        if self.rate_guard is not None and not self.rate_guard.allow(2):
            LIVE.warning("RateGuard 限流，跳过本轮报价")
            return

        self._cancel_both()

        buy_allowed = self._net_pos < self.config.max_position
        sell_allowed = self._net_pos > -self.config.max_position

        if buy_allowed:
            px = self._round_price(mid * (1 - self.config.spread_ratio))
            self._place(OrderSide.BUY, px)
        if sell_allowed:
            px = self._round_price(mid * (1 + self.config.spread_ratio))
            self._place(OrderSide.SELL, px)

    def _round_price(self, value: float) -> Price:
        return self.instrument.make_price(value)  # make_price 按合约精度取整

    def _place(self, side: OrderSide, price: Price) -> None:
        qty = self.instrument.make_qty(Decimal(str(self.config.order_size)))
        order = self.order_factory.limit(
            instrument_id=self._iid,
            order_side=side,
            quantity=qty,
            price=price,
        )
        if side == OrderSide.BUY:
            self._bid_id = order.client_order_id
        else:
            self._ask_id = order.client_order_id
        self.submit_order(order)
        if self.metrics is not None:
            self.metrics.bump("orders_submitted")
        LIVE.info(f"挂单 {side} {qty} @ {price}")

    def _cancel_both(self) -> None:
        for oid in (self._bid_id, self._ask_id):
            if oid is None:
                continue
            order = self.cache.order(oid)
            if order is not None and order.is_open:
                self.cancel_order(order)

    # ---------- 事件 ----------
    def on_event(self, event) -> None:
        if isinstance(event, OrderFilled):
            signed = float(event.last_qty) * (1 if event.order_side == OrderSide.BUY else -1)
            self._net_pos += signed
            if self.metrics is not None:
                self.metrics.bump("orders_filled")
                self.metrics.set_position(self._net_pos)
            LIVE.info(f"成交: {event.order_side} {event.last_qty} @ {event.last_px} 净持仓≈{self._net_pos:.6f}")
            if self.notifier is not None:
                self.notifier.send("成交", f"{event.order_side} {event.last_qty} @ {event.last_px} 净持仓 {self._net_pos:.4f}")
            if event.client_order_id == self._bid_id:
                self._bid_id = None
            elif event.client_order_id == self._ask_id:
                self._ask_id = None
            if self._last_mid:
                self._requote(self._last_mid)
        elif isinstance(event, OrderRejected):
            if self.metrics is not None:
                self.metrics.bump("orders_rejected")
            LIVE.warning(f"订单被拒: {event.client_order_id} {event.reason}")
            if self.notifier is not None:
                self.notifier.send("拒单", str(event.reason))
            if event.client_order_id == self._bid_id:
                self._bid_id = None
            elif event.client_order_id == self._ask_id:
                self._ask_id = None
        elif isinstance(event, OrderCanceled):
            if event.client_order_id == self._bid_id:
                self._bid_id = None
            elif event.client_order_id == self._ask_id:
                self._ask_id = None
