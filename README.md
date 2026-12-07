---
title: Face-ID Attendance System
emoji: 🛡️
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# 🛡️ Face-ID Attendance System

A full-stack **biometric facial recognition and GPS-geofenced attendance system** designed to work seamlessly on both **mobile phones (Android / iOS browsers)** and **laptops / desktops**.

In production, a single FastAPI container serves both the REST API (`/api/v1`) and the compiled React frontend (`/`) over HTTPS — avoiding CORS issues and mixed-content blocks when accessing the camera and GPS on mobile devices.

---

## ✨ Key Features

- **📱 Mobile & 💻 Laptop Ready**
  - Responsive layout with a bottom navigation bar on mobile and full tables on desktop.
  - **Camera Capture (`CameraCapture.jsx`)**: Front/back camera flip on mobile, multi-webcam selector on laptops, clear permission/HTTPS error messages, and native photo upload fallback (`<input capture>`).
  - **Smart Geolocation (`geolocation.js`)**: Uses high-accuracy GPS on mobile phones and automatically falls back to Wi-Fi/network location on laptops without GPS chips, with a live zone preview (`OFFICE`, `HOME`, or `REMOTE`) before punching.
  - **Installable PWA**: Configured with `manifest.webmanifest` so mobile and desktop users can add it to their home screen.
- **🧠 Facial Biometrics (`InsightFace buffalo_l`)**
  - Extracts 512-dimensional ArcFace embeddings with face-crop Laplacian sharpness validation and automatic downscaling of large mobile photos (`max 1024px`).
  - Cosine similarity matching (default `SIMILARITY_THRESHOLD=0.48`, configurable via environment variable).
- **📍 3-Zone Geofencing & Approvals**
  - **Office Zone (`OFFICE`)**: Within assigned office radius → `AUTO_APPROVED`.
  - **Home Zone (`HOME`)**: Within employee's registered home radius → `AUTO_APPROVED`.
  - **Remote Zone (`REMOTE`)**: Outside both zones → `PENDING` approval, with background OpenStreetMap Nominatim address lookup and Google Maps link for Department Heads / Admins.
- **🔐 Role-Based Access Control**
  - `EMPLOYEE`: Check In / Check Out, view attendance history, export CSV, change password.
  - `DEPT_HEAD`: All Employee features + approve/reject `REMOTE` punches for their department with custom rejection reasons.
  - `HR_MANAGER`: All Employee features + onboard employees, manage employee directory, update home geofences, and enroll/re-enroll faces.
  - `ADMIN`: Full system control including all approvals, employee management, and Office/Department CRUD.

---

## 🧱 Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, `react-webcam`, Axios |
| **Backend** | Python 3.12, FastAPI, Uvicorn, SQLAlchemy 2.0, Pydantic Settings |
| **Biometrics** | InsightFace (`buffalo_l`), ONNXRuntime, OpenCV (`opencv-python-headless`), NumPy |
| **Auth & Security** | JWT (`python-jose`), `bcrypt` password hashing, account lockout after 5 failed attempts |
| **Database** | SQLite (local default) / PostgreSQL (production via `DATABASE_URL`) |
| **Deployment** | Multi-stage Docker (`node:20-alpine` + `python:3.12-slim`) on Hugging Face Spaces |

---

## 📁 Project Structure

```text
face-attendance-system/
├── Dockerfile                          # Multi-stage build (React frontend + FastAPI + InsightFace buffalo_l)
├── README.md                           # Documentation + Hugging Face Spaces Docker metadata
├── .dockerignore
├── .gitignore
├── backend/
│   ├── .env.example                    # Environment variable template
│   ├── requirements.txt                # Python dependencies (including psycopg2-binary for PostgreSQL)
│   ├── tests/
│   │   └── test_app.py                 # Pytest suite (auth, org CRUD, employees, punch, approvals)
│   └── app/
│       ├── main.py                     # FastAPI entry point, seed data, CORS, SPA static file serving
│       ├── core/
│       │   ├── config.py               # App settings & environment variables
│       │   ├── datetime_utils.py       # UTC helpers
│       │   └── security.py             # Password hashing & JWT creation
│       ├── db/
│       │   ├── base.py                 # SQLAlchemy declarative Base
│       │   └── session.py              # SQLite & PostgreSQL engine setup
│       ├── models/                     # User, Department, OfficeLocation, UserHomeLocation, UserBiometric, AttendanceLog, AttendanceApproval
│       ├── services/
│       │   ├── biometrics_service.py   # Face detection, sharpness check, embedding & similarity
│       │   └── geofence_service.py     # Haversine distance & OFFICE/HOME/REMOTE evaluation
│       └── api/
│           ├── deps.py                 # JWT token validation & current user dependency
│           └── v1/
│               ├── router.py
│               └── endpoints/          # auth.py, attendance.py, employees.py, approvals.py, org.py
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js                  # Dev proxy (/api -> http://localhost:8000)
    ├── public/
    │   └── manifest.webmanifest        # PWA manifest for mobile/desktop install
    └── src/
        ├── App.jsx                     # Role-based tab routing
        ├── context/                    # AuthContext.jsx & useAuth.js
        ├── services/api.js             # Axios client ('/api/v1' in prod, ':8000/api/v1' in dev)
        ├── utils/geolocation.js        # GPS + laptop Wi-Fi fallback + zone classification
        └── components/
            ├── Login.jsx
            ├── Navbar.jsx              # Top bar, mobile bottom nav, Account/Change Password modal
            ├── CameraCapture.jsx       # Reusable mobile/laptop camera + upload fallback
            ├── AttendancePunch.jsx     # Daily punch terminal + status + GPS preview
            ├── MyAttendanceHistory.jsx # Personal logs, stats, rejection reasons & CSV export
            ├── DeptHeadApprovals.jsx   # Pending/Approved/Rejected remote punches + Map links
            ├── EmployeeRegistration.jsx# Employee Directory, Enroll New, Update Face & Edit Details
            └── AdminSettings.jsx       # Office & Department management
```

---

## 🔄 How the System Works

```text
[Mobile / Laptop Browser]
   │  1. Acquires GPS (high-accuracy GPS -> Wi-Fi fallback)
   │  2. Captures face frame (Webcam or Upload fallback)
   ▼
[FastAPI Backend (/api/v1/attendance/punch)]
   │  3. Verifies JWT user & checks today's check-in/out state
   │  4. Resizes image (<=1024px), detects single face, checks sharpness
   │  5. Computes cosine similarity vs stored embedding (>= 0.48)
   │  6. Evaluates Haversine distance:
   │       ├── Within Office radius ──► OFFICE (AUTO_APPROVED)
   │       ├── Within Home radius   ──► HOME   (AUTO_APPROVED)
   │       └── Outside both         ──► REMOTE (PENDING -> Dept Head / Admin Approval)
   ▼
[SQLite / PostgreSQL Database]
```

---

## 💻 Running Locally (VS Code)

### Prerequisites
- **Python 3.12+** (with `backend/venv` or a virtual environment)
- **Node.js 20+** and **npm**

### Option 1: Unified Production Mode (Single URL, Matches Hosted Setup)
```powershell
# 1. Build the React frontend
cd frontend
npm install
npm run build

# 2. Start FastAPI (serves both API and built UI on port 7860)
cd ..\backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 7860
```
Open **http://127.0.0.1:7860** in your browser.

### Option 2: Development Mode (Hot Reload for Coding)
Run in two separate VS Code terminals:

- **Terminal 1 — Backend (port 8000)**:
  ```powershell
  cd backend
  .\venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
  ```
- **Terminal 2 — Frontend (port 5173)**:
  ```powershell
  cd frontend
  npm run dev
  ```
Open **http://localhost:5173**.

### Option 3: Local Docker Container
```powershell
docker build -t faceid-app .
docker run -p 7860:7860 -e SECRET_KEY="my-local-secret" faceid-app
```
Open **http://127.0.0.1:7860**.

### Run Tests & Lint
```powershell
# Frontend lint & production build
cd frontend
npm run lint
npm run build

# Backend pytest suite
cd ..\backend
.\venv\Scripts\python.exe -m pytest -v
```

---

## ☁️ Free Cloud Hosting (Hugging Face Spaces + Neon PostgreSQL)

> **Why Hugging Face Spaces?** Mobile phones and laptops **require HTTPS** for camera and GPS access, and InsightFace `buffalo_l` needs >512 MB RAM. Hugging Face Spaces provides **16 GB RAM, 2 vCPU, and automatic HTTPS for free**.

1. **Create a Free Persistent Database** at [Neon](https://neon.tech) and copy your `postgresql://...` connection string.
2. **Create a Free Docker Space** at [Hugging Face Spaces](https://huggingface.co/new-space):
   - **Space SDK**: `Docker` → `Blank`
   - **Hardware**: `CPU basic (16GB RAM · 2 vCPU · Free)`
3. **Add Secrets** in your Space under **Settings → Variables and secrets**:
   - `DATABASE_URL` = your Neon `postgresql://...` URL
   - `SECRET_KEY` = a strong random secret string
4. **Push Code to Your Space** (use a Hugging Face **Write** token from https://huggingface.co/settings/tokens when prompted):
   ```powershell
   git remote add hf https://huggingface.co/spaces/YOUR_HF_USERNAME/YOUR_SPACE_NAME
   git push hf main
   ```
5. **Open Your Live App**:
   - **App URL (for Mobile & Laptop users)**: `https://YOUR_HF_USERNAME-YOUR_SPACE_NAME.hf.space`
   - **Space Page**: `https://huggingface.co/spaces/YOUR_HF_USERNAME/YOUR_SPACE_NAME`

---

## 🚀 First-Time Setup After Launch

1. **Default Admin Login** (auto-seeded on startup when DB is empty):
   - **Username**: `admin`
   - **Password**: `admin123`
2. **Change Password Immediately**: Click the `admin (ADMIN)` badge in the top bar → update password.
3. **Configure Offices & Departments**: Go to **Settings** → add your office coordinates (or click `GPS`) and departments.
4. **Enroll Admin Face & Home Geofence**: Go to **Employees → Directory** → click **Enroll Face** and **Edit Details** on `System Administrator`.
5. **Onboard Employees**: Go to **Employees → + Enroll New** to register staff with their face and home coordinates.

---

## 🛠️ How to Edit Code & Update the Live System

| What to Customize | File to Edit |
| --- | --- |
| Face match threshold (`0.48` default) | [backend/app/core/config.py](backend/app/core/config.py) or `SIMILARITY_THRESHOLD` Space variable |
| Image blur / detection thresholds | [backend/app/services/biometrics_service.py](backend/app/services/biometrics_service.py) |
| Geofence classification rules | [backend/app/services/geofence_service.py](backend/app/services/geofence_service.py) |
| Backend API routes | [backend/app/api/v1/endpoints/](backend/app/api/v1/endpoints) |
| Camera / GPS frontend behavior | [frontend/src/components/CameraCapture.jsx](frontend/src/components/CameraCapture.jsx) & [frontend/src/utils/geolocation.js](frontend/src/utils/geolocation.js) |
| UI screens & Tailwind styling | [frontend/src/components/](frontend/src/components) |

**After editing in VS Code**, verify and push updates:
```powershell
# 1. Verify frontend & backend
cd frontend; npm run lint; npm run build
cd ..\backend; .\venv\Scripts\python.exe -m pytest -v

# 2. Push to GitHub (and Hugging Face if connected)
cd ..
git add .
git commit -m "Describe your change"
git push origin main
git push hf main   # triggers automatic live rebuild on Hugging Face Spaces
```

---

## ⚙️ Environment Variables (`backend/.env.example`)

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///./attendance.db` | Database connection URL (use Neon `postgresql://...` in production) |
| `SECRET_KEY` | `PRODUCTION_SECRET_KEY_...` | Secret key used to sign JWT access tokens (change in production!) |
| `SIMILARITY_THRESHOLD` | `0.48` | Minimum cosine similarity (`0.0–1.0`) for face verification |
| `INSIGHTFACE_MODEL` | `buffalo_l` | InsightFace model pack (`buffalo_l` recommended) |
| `PRELOAD_FACE_MODEL` | `true` | Warm up face model in background thread on server startup |
| `CORS_ORIGINS` | `*` | Allowed CORS origins (comma-separated) |

---

## 🩺 Troubleshooting

- **Camera or GPS blocked on mobile**: Ensure you access the `https://` URL (browsers block camera and GPS on plain `http://` except `localhost`).
- **Laptop marks punches as `REMOTE`**: Laptops without GPS hardware estimate location via Wi-Fi (`±200m–2km`). Increase the Office/Home geofence radius in **Settings**/**Employees**, or punch from a mobile phone.
- **Face mismatch across devices**: Re-enroll the user's face in even front lighting via **Employees → Directory → Update Face**, or adjust `SIMILARITY_THRESHOLD` slightly (e.g., `0.45`).
