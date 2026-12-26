# Argus — Hybrid AI-Generated Image Detection

Argus is an explainable, hybrid system that detects AI-generated images by combining four complementary signals into a single verdict with a visual **Grad-CAM** explanation and a per-module evidence report.

## Architecture

- **Frontend (`frontend/`)** — **Next.js** (App Router, TypeScript, Tailwind CSS), ready to deploy on **Vercel**.
- **Backend (`backend/`)** — **FastAPI** inference server wrapping PyTorch (`ConvNeXt-Tiny` + `MiDaS_small`, legacy `EfficientNet-B0` fallback), Hann-windowed 2D FFT + RGB residual analysis (`HistGradientBoosting`), 16-stat depth consistency (`HistGradientBoosting`), EXIF metadata inspection, logit-space logistic regression fusion, and Grad-CAM. Packaged with a `Dockerfile` for **Google Cloud Run**.
- **ML Pipeline (`backend/src/`)** — Dataset preparation (56,290 balanced images across 10 seen generators + **BigGAN** and **FLUX.1 Schnell** held out for zero-shot unseen evaluation), training, and ablation/CI evaluation scripts.
- **Colab Notebook (`notebooks/`)** — Ready-to-run Google Colab notebook for training on a free T4 GPU.

## Dataset Plan (56,290 Images · 10 Seen + 2 Unseen Generators)

| Subset | Images | Purpose |
| :--- | :---: | :--- |
| Seen generators (`SD v1.4`, `SD v1.5`, `Midjourney`, `ADM`, `GLIDE`, `Wukong`, `VQDM`, `SDXL`, `Kandinsky 2.2`, `PixArt-Σ`) | **51,178** | Stratified 70% / 15% / 15% split (`35,812` train / `7,676` val / `7,690` seen test) |
| Held-out unseen GAN (**`BigGAN`**) | **4,000** | Zero-shot cross-generator test only (never seen in training or validation) |
| Held-out unseen DiT (**`FLUX.1 Schnell`**) | **1,112** | Zero-shot modern DiT test only (never seen in training or validation) |

## Benchmark Highlights (v1 → v2)

| Split | Model | Accuracy | Recall (AI) | Precision | ROC-AUC |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Unseen BigGAN** (4,000) | v1 Hybrid | 80.1% | 65.0% | 93.1% | 0.960 |
| **Unseen BigGAN** (4,000) | **v2 Hybrid (`@0.455`)** | **95.0%** | **92.7%** | **97.3%** | **0.989** |
| **Unseen FLUX** (1,112) | **v2 Hybrid (`@0.455`)** | **87.0%** | **76.3%** | **97.0%** | **0.974** |
| **Seen Test** (7,690 · 10 gens) | **v2 Hybrid (`@0.50`)** | **97.6%** | **97.5%** | **97.7%** | **0.997** |

## Quick Start

### 1. Run Backend Locally
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Health check: `http://localhost:8000/health`

*(Note: If trained weights are not yet present in `artifacts/`, the backend runs in **heuristic/untrained fallback mode** for metadata + FFT + ImageNet-backbone testing and clearly flags `weights_loaded: false` in the response.)*

### 2. Run Frontend Locally
```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev
```
Open `http://localhost:3000`.

### 3. Train on Google Colab (Free T4 GPU)
1. Upload `notebooks/argus_colab_training.ipynb` to [Google Colab](https://colab.research.google.com/).
2. Select **Runtime → Change runtime type → T4 GPU**.
3. Run the cells to download the GenImage subset, build the 40,000-image manifests (with **BigGAN** held out), train `EfficientNet-B0`, the frequency & depth branches, and the logistic regression fusion model.
4. Download the generated `artifacts/` folder and place it in the root of this repo (or upload it to your Hugging Face Space / Cloud Run container).

## Deployment

- **Frontend (Vercel):** Import the repo, set **Root Directory** to `frontend`, and add environment variable `NEXT_PUBLIC_API_URL` pointing to your deployed backend URL.
- **Backend (Hugging Face Spaces — Docker):** Push the `backend/` folder (plus `configs/` and trained `artifacts/`) or build with `backend/Dockerfile` (`2 vCPU, 16 GB RAM` free tier fits PyTorch + MiDaS comfortably).
- **Backend (Google Cloud Run):**
  ```bash
  gcloud run deploy argus-api --source . --region us-east1 --memory 4Gi --cpu 2 --allow-unauthenticated
  ```

## Evaluation Metrics
Reported by `backend/src/evaluate.py` for both the **CNN-only baseline** and the **hybrid fusion model** on both the **seen test set** and the **unseen BigGAN test set**:
- Accuracy, Precision, Recall, F1-score, ROC-AUC, and Confusion Matrix.

## License
Academic use only. GenImage is licensed under CC BY-NC-SA 4.0.
