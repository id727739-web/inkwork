# -*- mode: python ; coding: utf-8 -*-
from pathlib import Path
from runpy import run_path

block_cipher = None
ROOT = Path(SPECPATH).resolve()
SIBLING_ASSIST = ROOT.parent / "assist"
INKWORK_ASSIST = Path.home() / "Desktop" / "inkwork" / "assist"
SITE_FALLBACK = ROOT.parent / "site"
WEB_SOURCE = SIBLING_ASSIST if SIBLING_ASSIST.is_dir() else (INKWORK_ASSIST if INKWORK_ASSIST.is_dir() else SITE_FALLBACK)
FREEFALL_SRC = ROOT.parent / "freefall" / "src"
PATHEX = [str(ROOT)] + ([str(FREEFALL_SRC)] if FREEFALL_SRC.is_dir() else [])

EXCLUDES = [
    "torch", "torchvision", "torchaudio", "cv2", "PyQt5", "PySide6", "PySide2",
    "scipy", "pandas", "matplotlib", "sklearn", "scikit-learn", "skimage",
    "tkinter", "_tkinter", "IPython", "ipykernel", "jupyter", "notebook",
    "playwright", "selenium", "anthropic", "openai", "google", "tensorboard",
    "nltk", "spacy", "easyocr", "librosa", "TTS", "coqui_tts", "demucs",
    "frida", "bitsandbytes", "sympy", "numba", "llvmlite", "pyarmor",
    "yt_dlp", "discord", "fastapi", "uvicorn", "starlette", "Flask",
    "pytest", "setuptools", "pip", "wheel", "pypdf", "PyPDF2", "lxml",
]

datas = [
    (str(ROOT / "assets" / "models" / "board.onnx"), "assets/models"),
    (str(ROOT / "assets" / "models" / "locator.onnx"), "assets/models"),
    (str(WEB_SOURCE), "assist"),
]

for asset in run_path(str(ROOT / "paths.py"))["PRACTICE_FILES"]:
    source = ROOT.parent / asset
    if not source.is_file():
        raise FileNotFoundError(source)
    datas.append((str(source), str(Path("practice") / Path(asset).parent)))

a = Analysis(
    [str(ROOT / "app.py")],
    pathex=PATHEX,
    binaries=[],
    datas=datas,
    hiddenimports=[
        "mouse_control",
        "freefall_agent",
        "freefall.chess_player",
        "sounddevice",
        "chess",
        "chessimg2pos",
        "chessimg2pos.v2",
        "chessimg2pos.v2.fen",
        "chessimg2pos.v2.legality",
        "chessimg2pos.v2.postprocess",
        "chessimg2pos.v2.predictor_common",
        "chessimg2pos.v2.preprocess",
        "onnxruntime",
        "mss",
        "PIL",
        "PIL.Image",
        "requests",
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=EXCLUDES,
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name="UniversalBoardAssist",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=str(ROOT / "assets" / "app.ico"),
)
