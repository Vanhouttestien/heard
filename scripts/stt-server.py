import io
import json
import os
import tempfile
from email import policy
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, HTTPServer

from faster_whisper import WhisperModel

HOST = os.environ.get('STT_HOST', '127.0.0.1')
PORT = int(os.environ.get('STT_PORT', '9180'))
MODEL_NAME = os.environ.get('STT_WHISPER_MODEL', 'base')
MAX_BYTES = 8 * 1024 * 1024

model = WhisperModel(MODEL_NAME, device='cpu', compute_type='int8', cpu_threads=4)


def parse_multipart(content_type, body):
    header = ('Content-Type: ' + content_type + '\r\nMIME-Version: 1.0\r\n\r\n').encode('utf-8', 'ignore')
    msg = BytesParser(policy=policy.default).parsebytes(header + body)
    fields = {}
    audio = None
    filename = 'question.webm'
    for part in msg.iter_parts():
        name = part.get_param('name', header='content-disposition')
        if not name:
            continue
        value = part.get_payload(decode=True)
        if name == 'file' and value:
            audio = value
            filename = part.get_filename() or filename
        elif value is not None:
            fields[name] = value.decode('utf-8', 'ignore').strip()
    return audio, fields, filename


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def send_json(self, obj, status=200):
        data = json.dumps(obj).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.split('?')[0] == '/health':
            self.send_json({'ok': True, 'model': MODEL_NAME})
        else:
            self.send_json({'error': 'not_found'}, 404)

    def do_POST(self):
        if self.path.split('?')[0] != '/v1/audio/transcriptions':
            self.send_json({'error': 'not_found'}, 404)
            return
        length = int(self.headers.get('Content-Length') or 0)
        if length <= 0 or length > MAX_BYTES:
            self.send_json({'error': 'invalid_audio_size'}, 400)
            return
        body = self.rfile.read(length)
        content_type = self.headers.get('Content-Type', '')
        if content_type.lower().startswith('multipart/form-data'):
            audio, fields, filename = parse_multipart(content_type, body)
            language = fields.get('language') or None
        else:
            audio = body
            language = None
            filename = 'question.webm'
        if not audio:
            self.send_json({'error': 'missing_file'}, 400)
            return
        if language not in ('en', 'nl', 'sv'):
            language = None
        suffix = os.path.splitext(filename)[1] or '.webm'
        tmp_path = None
        try:
            with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
                tmp.write(audio)
                tmp_path = tmp.name
            segments, _info = model.transcribe(tmp_path, language=language, beam_size=1, vad_filter=False)
            text = ' '.join(seg.text.strip() for seg in segments).strip()
            self.send_json({'text': text})
        except Exception as err:
            self.send_json({'error': 'transcription_failed', 'reason': str(err)[:160]}, 500)
        finally:
            if tmp_path and os.path.exists(tmp_path):
                os.remove(tmp_path)


if __name__ == '__main__':
    server = HTTPServer((HOST, PORT), Handler)
    print('Heard local STT listening on http://%s:%d (model=%s)' % (HOST, PORT, MODEL_NAME), flush=True)
    server.serve_forever()
