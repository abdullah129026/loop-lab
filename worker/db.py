"""Supabase PostgREST client over stdlib urllib, service role key.

The service key is used in headers only and never appears in errors.
"""

import json
import urllib.error
import urllib.parse
import urllib.request


class DBError(Exception):
    def __init__(self, message, status=None):
        super().__init__(message)
        self.status = status


class Supabase:
    def __init__(self, cfg):
        self.base = cfg.supabase_url.rstrip("/")
        self.key = cfg.supabase_service_role_key

    def _request(self, method, path, params=None, body=None, prefer=None,
                 raw=False, content_type="application/json"):
        url = self.base + path
        if params:
            url += "?" + urllib.parse.urlencode(params)
        headers = {"apikey": self.key, "Authorization": "Bearer " + self.key,
                   "Content-Type": content_type}
        if prefer:
            headers["Prefer"] = prefer
        data = None
        if body is not None:
            data = body if isinstance(body, bytes) else json.dumps(body).encode()
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                payload = resp.read()
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:300]
            raise DBError("supabase %s %s -> %s: %s"
                          % (method, path, e.code, detail), status=e.code)
        except (urllib.error.URLError, TimeoutError) as e:
            raise DBError("supabase unreachable: %s" % e)
        if raw:
            return payload.decode(errors="replace")
        if not payload:
            return None
        return json.loads(payload.decode())

    def select(self, table, params=None):
        return self._request("GET", "/rest/v1/" + table, params=params) or []

    def insert(self, table, row):
        rows = self._request("POST", "/rest/v1/" + table, body=row,
                             prefer="return=representation")
        return rows[0] if rows else None

    def update(self, table, params, patch):
        """Conditional update. Empty result means the condition lost a race."""
        return self._request("PATCH", "/rest/v1/" + table, params=params,
                             body=patch, prefer="return=representation") or []

    def delete(self, table, params):
        return self._request("DELETE", "/rest/v1/" + table, params=params,
                             prefer="return=representation") or []

    def rpc(self, name, args):
        return self._request("POST", "/rest/v1/rpc/" + name, body=args)

    def storage_upload(self, bucket, path, text):
        self._request("POST", "/storage/v1/object/%s/%s" % (bucket, path),
                      body=text.encode(), content_type="text/plain",
                      prefer="resolution=merge-duplicates")
        return "%s/%s" % (bucket, path)

    def storage_download(self, bucket, path):
        return self._request("GET", "/storage/v1/object/%s/%s" % (bucket, path),
                             raw=True)
