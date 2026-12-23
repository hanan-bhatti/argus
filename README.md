# Argus — Hybrid AI-Generated Image Detection

Argus is an explainable, hybrid system that detects AI-generated images by combining four complementary signals into a single verdict with a visual **Grad-CAM** explanation and a per-module evidence report.

## Architecture

- **Frontend (`frontend/`)** — **Next.js** (App Router, TypeScript, Tailwind CSS), ready to deploy on **Vercel**.
- **Backend (`backend/`)** — **FastAPI** inference server wrapping PyTorch (`EfficientNet-B0` + `MiDaS_small`), 2D FFT frequency analysis, EXIF metadata inspection, logistic regression fusion, and Grad-CAM. Packaged with a `Dockerfile` for **Hugging Face Spaces** or **Google Cloud Run**.
- **ML Pipeline (`backend/src/`)** — Dataset preparation (40,000 balanced GenImage subset with **BigGAN** held out for unseen-generator evaluation), training, and evaluation scripts.
- **Colab Notebook (`notebooks/`)** — Ready-to-run Google Colab notebook for training on a free T4 GPU.

## Dataset Plan (40,000 Images + Unseen GAN Test)

| Subset | Real | AI-Generated | Total | Purpose |
| :--- | :---: | :---: | :---: | :--- |
| Seen generators (`SD v1.4`, `Midjourney`, `ADM`, `GLIDE`, `Wukong`, `VQDM`) | 20,000 | 20,000 | **40,000** | Stratified 70% / 15% / 15% split (train / val / seen test) |
| Held-out unseen GAN (**`BigGAN`**) | 2,000 | 2,000 | **4,000** | Zero-shot cross-generator test only (never seen in training or validation) |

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
