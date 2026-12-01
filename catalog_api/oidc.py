"""Authorization-code client for a single configured HTTPS OpenID issuer."""
from dataclasses import dataclass
import os
from urllib.parse import quote_plus, urlsplit

import httpx
import jwt
from oauthlib.oauth2 import WebApplicationClient


def https_url(value: str) -> str:
    url = urlsplit(value)
    if (url.scheme != "https" or not url.hostname or url.username is not None
            or url.password is not None or url.fragment or "\\" in value):
        raise ValueError("Invalid HTTPS URL")
    return value


@dataclass(frozen=True)
class Provider:
    issuer: str
    client_id: str
    client_secret: str
    callback: str

    @classmethod
    def configured(cls, origin: str):
        issuer = https_url(os.environ["OIDC_ISSUER"])
        client_id = os.environ["OIDC_CLIENT_ID"]
        secret = os.environ["OIDC_CLIENT_SECRET"]
        if not client_id or not secret or urlsplit(issuer).query:
            raise ValueError("Incomplete provider configuration")
        return cls(issuer, client_id, secret, origin + "/api/v1/auth/callback")

    def metadata(self, http):
        url = self.issuer.rstrip("/") + "/.well-known/openid-configuration"
        metadata = http.get(url).raise_for_status().json()
        if metadata["issuer"] != self.issuer:
            raise ValueError("Invalid provider metadata")
        return metadata

    def authorize(self, http, state, nonce, verifier):
        endpoint = https_url(self.metadata(http)["authorization_endpoint"])
        oauth = WebApplicationClient(self.client_id)
        return oauth.prepare_request_uri(
            endpoint, redirect_uri=self.callback, state=state, scope=["openid", "profile"],
            nonce=nonce, code_challenge=oauth.create_code_challenge(verifier, "S256"),
            code_challenge_method="S256",
        )

    def identity(self, http, code, nonce, verifier):
        metadata = self.metadata(http)
        endpoint = https_url(metadata["token_endpoint"])
        # RFC 6749 client_secret_basic form-encodes each credential before HTTP Basic.
        response = http.post(endpoint, auth=(quote_plus(self.client_id), quote_plus(self.client_secret)),
                             data={"grant_type": "authorization_code", "redirect_uri": self.callback,
                                   "code": code, "code_verifier": verifier})
        token = response.raise_for_status().json()["id_token"]
        header = jwt.get_unverified_header(token)
        if header.get("alg") != "RS256" or not isinstance(header.get("kid"), str):
            raise ValueError("Invalid signing key")
        keys = http.get(https_url(metadata["jwks_uri"])).raise_for_status().json()["keys"]
        matches = [k for k in keys if k.get("kid") == header["kid"] and k.get("kty") == "RSA"
                   and k.get("use", "sig") == "sig" and k.get("alg", "RS256") == "RS256"
                   and "verify" in k.get("key_ops", ["verify"])]
        if len(matches) != 1:
            raise ValueError("Unknown signing key")
        claims = jwt.decode(token, jwt.PyJWK(matches[0], algorithm="RS256").key, algorithms=["RS256"],
                            issuer=self.issuer, audience=self.client_id,
                            options={"require": ["iss", "aud", "exp", "iat", "sub", "nonce"]})
        audience = claims["aud"]
        if (claims["nonce"] != nonce or claims.get("azp", self.client_id) != self.client_id
                or isinstance(audience, list) and audience != [self.client_id]
                or not isinstance(claims["sub"], str) or not 0 < len(claims["sub"]) <= 255
                or not claims["sub"].isascii() or "\x00" in claims["sub"]):
            raise ValueError("Invalid identity claims")
        name = claims.get("name")
        return claims["sub"], (name.strip()[:120] if isinstance(name, str) and "\x00" not in name else "") or "Learner"


def provider_http():
    return httpx.Client(timeout=8, follow_redirects=False)
