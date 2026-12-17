# -*- mode: python ; coding: utf-8 -*-
from pathlib import Path

block_cipher = None
ROOT = Path(SPECPATH).resolve()

EXCLUDES = [
    "torch", "torchvision", "torchaudio", "cv2", "PyQt5", "PySide6", "PySide2",
    "onnxruntime", "chessimg2pos", "chess", "mss", "numpy",
    "scipy", "pandas", "matplotlib", "sklearn", "scikit-learn", "skimage",
    "tkinter", "_tkinter", "IPython", "ipykernel", "jupyter", "notebook",
    "playwright", "selenium", "anthropic", "openai", "google", "tensorboard",
    "nltk", "spacy", "easyocr", "librosa", "TTS", "coqui_tts", "demucs",
    "frida", "bitsandbytes", "sympy", "numba", "llvmlite", "pyarmor",
    "yt_dlp", "discord", "fastapi", "uvicorn", "starlette", "Flask",
    "pytest", "setuptools", "pip", "wheel", "pypdf", "PyPDF2", "lxml",
]

a = Analysis(
    [str(ROOT / "app.py")],
    pathex=[str(ROOT)],
    binaries=[],
    datas=[
        (str(ROOT / "assets" / "catalog.json.gz"), "assets"),
    ],
    hiddenimports=[
        "mido",
        "mido.backends",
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
    name="RobloxPianoStudio",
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
