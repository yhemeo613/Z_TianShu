"""Telegram 通知：token/chat_id 未配置或网络异常时安全降级。"""
import logging

import requests

LIVE = logging.getLogger("okx-engine.notify")


class Notifier:
    def __init__(self, token: str = "", chat_id: str = "", timeout: float = 5.0) -> None:
        self._url = f"https://api.telegram.org/bot{token}/sendMessage" if token else None
        self._chat_id = chat_id
        self._timeout = timeout

    def send(self, title: str, body: str = "") -> bool:
        """发送消息；返回是否成功。任何失败只记日志，绝不抛出。"""
        if not self._url or not self._chat_id:
            return False
        try:
            resp = requests.post(
                self._url,
                json={"chat_id": self._chat_id, "text": f"[{title}] {body}".strip()},
                timeout=self._timeout,
            )
            return resp.status_code == 200
        except Exception as e:  # noqa: BLE001 网络问题绝不影响交易主循环
            LIVE.warning(f"Telegram 发送失败（已忽略）: {e}")
            return False
