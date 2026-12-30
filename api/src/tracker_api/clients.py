"""Who a request comes from, as the lockout and the hasher queue count it (docs/api.md §4)."""

import ipaddress
import logging
from collections.abc import Mapping
from contextvars import ContextVar
from dataclasses import dataclass

log = logging.getLogger("tracker_api")


@dataclass(frozen=True)
class Client:
    """Who a request comes from, as lockout and the hasher queue count it (docs/api.md §4)."""

    #: An IPv4 address, an IPv6 /64, or the peer as the server saw it when it is not an address.
    key: str
    #: True when the key came from the proxy's client header (`CLIENT_IP_HEADER`). Without it,
    #: every request through the proxy looks like the proxy, so the queue does not limit it.
    vouched: bool


#: The client of the request being served. app.py's middleware sets it; endpoints and the OAuth
#: approval read it through `login` and the hasher. None outside a request, as in `tracker-admin`.
CLIENT: ContextVar[Client | None] = ContextVar("tracker_client", default=None)
#: The request's session cookie, if any, set by the same middleware. `login` reads it only when an
#: account's failure budget is spent, to let a browser signed in to that account through.
SESSION: ContextVar[str | None] = ContextVar("tracker_session", default=None)
_WARNED_NO_HEADER = False


def _client_key(address: str) -> str | None:
    """The address as one client: IPv4 as is, IPv6 by its /64 (one subscriber usually holds a
    whole /64). None when it is not an address."""
    try:
        ip = ipaddress.ip_address(address.strip())
    except ValueError:
        return None
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped is not None:
            return str(ip.ipv4_mapped)
        return str(ipaddress.ip_network(f"{ip}/64", strict=False))
    return str(ip)


Network = ipaddress.IPv4Network | ipaddress.IPv6Network


def _trusted(peer: str | None, trusted: tuple[Network, ...]) -> bool:
    if peer is None or not trusted:
        return False
    try:
        ip = ipaddress.ip_address(peer)
    except ValueError:
        return False
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return any(ip in network for network in trusted)


def client_of(
    peer: str | None, headers: Mapping[str, str], header: str | None, trusted: tuple[Network, ...]
) -> Client:
    """The client of a request from `peer`. `header` names the client-address header that the
    proxy in front sets (Cloudflare's CF-Connecting-IP). It is honoured only when `peer` is one
    of the `trusted` proxies, since any other caller could send it too. A missing or bad header
    falls back to the peer."""
    global _WARNED_NO_HEADER
    if header is not None and _trusted(peer, trusted):
        key = _client_key(headers.get(header.lower(), ""))
        if key is not None:
            return Client(key, vouched=True)
        if not _WARNED_NO_HEADER:
            _WARNED_NO_HEADER = True
            log.warning(
                "a trusted proxy sent no usable %s header; counting it as one client", header
            )
    if peer is None:
        return Client("unknown", vouched=False)
    return Client(_client_key(peer) or peer, vouched=False)
