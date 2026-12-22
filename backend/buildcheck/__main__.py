import secrets
import uvicorn
from .main import local

token = secrets.token_urlsafe(32)
app = local(token)
print(f"Open http://127.0.0.1:8765/#{token}", flush=True)
uvicorn.run(app, host="127.0.0.1", port=8765, access_log=False)
