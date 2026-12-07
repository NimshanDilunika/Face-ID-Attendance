---
title: Face-ID Attendance System
emoji: 🛡️
colorFrom: blue
colorTo: indigo
sdk: docker
app_port: 7860
pinned: false
---

# Face-ID Attendance System

A mobile- and laptop-ready biometric & geofenced attendance web application built with **FastAPI**, **InsightFace (`buffalo_l`)**, **SQLAlchemy**, and **React + Tailwind CSS**.

## Features
- **Mobile & Laptop Friendly**: Responsive UI with bottom mobile navigation, front/back camera flipping, multi-webcam selection, native photo upload fallback, and Wi-Fi/GPS geolocation fallback for laptops.
- **Facial Biometrics**: InsightFace ArcFace embeddings with face-crop sharpness validation and cosine similarity matching.
- **3-Zone Geofencing**: Automatically classifies punches as `OFFICE`, `HOME`, or `REMOTE` (requiring Department Head/Admin approval with reverse-geocoded addresses).
- **Role-Based Access**: `EMPLOYEE`, `DEPT_HEAD`, `HR_MANAGER`, and `ADMIN` with employee directory, biometric re-enrollment, office/department CRUD, CSV export, and password management.

## Free Hosting Setup (Hugging Face Spaces + Neon PostgreSQL)
1. **Database (Free Forever)**: Create a free PostgreSQL database at [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy the connection string (`postgresql://...`).
2. **App Hosting (Free 16 GB RAM, 2 vCPU, Automatic HTTPS)**:
   - Create a new **Docker Space** on [Hugging Face Spaces](https://huggingface.co/new-space).
   - Push this folder (`face-attendance-system/`) to the Space's Git repository.
   - In Space **Settings → Variables and Secrets**, add:
     - `DATABASE_URL` = your Neon/Supabase PostgreSQL URL (strongly recommended so data persists across Space restarts)
     - `SECRET_KEY` = a strong random string
3. Open the Space's HTTPS URL on your **mobile phone** or **laptop**! (HTTPS is enabled automatically, which browsers require for camera and GPS access.)

## Default Admin Login
- **Username**: `admin`
- **Password**: `admin123`
- Change the password immediately via the user badge in the top bar, and enroll your face & home location under **Employees → Directory**.
