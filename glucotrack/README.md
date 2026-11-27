# GlucoTrack

AI-assisted diabetes risk screening and longitudinal patient monitoring for hospitals.

- **Frontend:** React 19 (Vite), custom CSS, interactive SVG charts
- **Backend:** Python FastAPI
- **Database:** SQLite (file `backend/data/glucotrack.db`, created automatically)
- **Machine learning:** scikit-learn logistic regression trained on the **Pima Indians Diabetes** dataset (the same dataset as the Federated Learning Colab project)
- **PDF reports:** ReportLab

> Research and education prototype. Not a medical device. Screening results are not a diagnosis.

---

## 1. Quick start (easiest: one server, no Node.js needed)

The React app is already built (`frontend/dist`), and the FastAPI server serves it.

**You need:** Python 3.10 or newer.

**Windows**
```bat
cd glucotrack\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --port 8050
```

**macOS / Linux**
```bash
cd glucotrack/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --port 8050
```

Open **http://localhost:8050** in your browser.

On first start the server creates the database and adds **synthetic demo data**.

| Account | Email | Password |
|---|---|---|
| Administrator | `admin@riverside.demo` | `GlucoDemo2026` |
| Doctor | `doctor@riverside.demo` | `GlucoDemo2026` |
| Clinical staff | `staff@riverside.demo` | `GlucoDemo2026` |
| Second hospital (admin) | `admin@lakeview.demo` | `GlucoDemo2026` |

The login page has buttons that fill these in for you.
API documentation (Swagger): **http://localhost:8050/docs**

To start with an **empty** database and no demo data, delete `backend/data/glucotrack.db` and run:
```bash
GLUCOTRACK_SEED_DEMO=0 uvicorn app.main:app --port 8050          # macOS / Linux
set GLUCOTRACK_SEED_DEMO=0 && uvicorn app.main:app --port 8050   # Windows
```

## 2. Developing the frontend (optional, needs Node.js 18+)

Run the backend as above (port 8000), then in a second terminal:
```bash
cd glucotrack/frontend
npm install
npm run dev
```
Open **http://localhost:5173**. Vite forwards `/api` calls to the backend.
After you change the React code, run `npm run build` to update `frontend/dist`, which the backend serves.

## 3. Re-training the model (optional)

```bash
cd glucotrack/backend
python ml/train.py
```
This reads `ml/data/pima_indians_diabetes.csv` and writes `ml/artifacts/model.json`. Restart the server afterwards.

Current model (test set of 116 patients that were never used for training):
ROC-AUC **0.837**, 5-fold cross-validated ROC-AUC **0.836 ± 0.020**. The Colab federated project reached 0.836 to 0.837 over 5 splits on the same data.

## 4. Running the tests

```bash
cd glucotrack/backend
pip install pytest httpx
python -m pytest -q
```
There are 22 tests. They cover login, registration, role checks, hospital isolation, validation, the full multi-visit workflow, PDF reports, append-only history, user management and login lockout.

---

## What it does

| Area | Features |
|---|---|
| Landing page | Product overview, features, how it works, security & privacy, live model metrics |
| Screening portal (public) | Eight-factor form with units and validation, Calculate button, percentage result, gauge, explanation, factor effects, disclaimer. **Nothing is stored.** |
| Hospital accounts | Register a hospital (creates its admin), sign in, sign out, roles: admin / doctor / clinical staff |
| New screening | Pick or create a patient reference ID, enter the 8 factors, preview the result, compare with the previous visit, **confirm and save as a new visit**, download the PDF |
| Patients | Wide searchable table: visits, latest risk, band, change vs previous visit, glucose, BMI |
| Patient history (longitudinal) | Horizontal visit timeline, risk-over-time chart with band lines, a chart for every factor, all-visits comparison table, change since first and previous visit, trend per year, band changes, per-visit details and PDF |
| Records & reports | Every saved screening with filters and PDF download |
| Team (admin) | Add staff, change roles, deactivate or reactivate (with confirmation) |
| Audit log (admin) | Sign-ins, failed sign-ins, record views, screenings, reports, account changes |
| Model page | Dataset, method, test metrics, calibration, feature weights, limitations, federated-model cross-check |

### The model
- Data: Pima Indians Diabetes, 768 patients (268 with diabetes), 8 features
- Zeros in glucose, blood pressure, skin thickness, insulin and BMI are treated as missing and filled with training medians; features are standardised
- Logistic regression; regularisation chosen on a validation set; tested once on a held-out test set
- Exported as JSON (`ml/artifacts/model.json`), so the server needs no scikit-learn or pickle files to make predictions
- Each result also shows the estimate from the **federated model (FedAvg + DP-SGD + secure aggregation)** from the Colab project as a cross-check
- Risk bands: Low below 30%, Moderate 30 to 49%, High 50% and above

### Security
- Passwords: PBKDF2-SHA256, 390,000 iterations, random salt; minimum 10 characters with letters and numbers
- Signed JWT sessions (8 hours); role and hospital re-checked from the database on every request
- Login lockout after 5 failed attempts (15 minutes); rate limit on the public screening endpoint
- Role-based access control; every query is limited to the user's own hospital
- Input validation on the server (Pydantic + range checks) and in the browser
- **Screenings and audit entries are append-only:** database triggers block any UPDATE or DELETE
- Security headers (CSP, X-Frame-Options, nosniff, no-referrer); `Cache-Control: no-store` on API responses
- Pseudonymous patients only: reference IDs, no names or identity numbers

For real deployment you would also need HTTPS, a secret key set with `GLUCOTRACK_SECRET`, backups, and a clinical and legal review.

## Settings (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `GLUCOTRACK_SECRET` | random key saved in `backend/data/.secret_key` | Key used to sign login tokens |
| `GLUCOTRACK_DB` | `backend/data/glucotrack.db` | Database file |
| `GLUCOTRACK_SEED_DEMO` | `1` | Set to `0` to skip the demo data |
| `GLUCOTRACK_TOKEN_MINUTES` | `480` | Session length in minutes |
| `GLUCOTRACK_CORS` | `http://localhost:5173` | Allowed origins for the Vite dev server |

## Folder structure

```
glucotrack/
├── backend/
│   ├── app/
│   │   ├── main.py            FastAPI app, middleware, error handling, serves frontend/dist
│   │   ├── config.py db.py security.py schemas.py deps.py seed.py
│   │   ├── ml/predictor.py    risk estimate, validation, explanation
│   │   ├── routers/           auth, users, patients, assessments, misc (screening, model, dashboard, audit)
│   │   └── services/          users, patients, analytics, reports (PDF), audit
│   ├── ml/train.py            model training script
│   ├── ml/data/               Pima Indians Diabetes CSV
│   ├── ml/artifacts/model.json
│   ├── tests/                 pytest suite
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── App.jsx main.jsx styles.css
    │   ├── components/        TopNav, charts, screening form + result, UI parts
    │   ├── pages/             Landing, Screening, Auth, Dashboard, NewScreening, Patients, PatientDetail, Records, Admin, ModelInfo
    │   └── lib/               api client, router, context (auth, toasts, confirm), fields, formatting
    ├── dist/                  built app (served by the backend)
    ├── index.html package.json vite.config.js
```

## Main API endpoints

| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` · GET `/api/auth/me` | public / signed in |
| POST | `/api/screening/assess` (not stored) · GET `/api/model` | public |
| GET/POST | `/api/patients` · GET `/api/patients/next-reference` | all roles |
| GET | `/api/patients/{ref}` (patient + history + analytics), `/api/patients/{ref}/assessments`, `/api/patients/{ref}/analytics` | all roles |
| POST | `/api/patients/{ref}/assessments` (save a new visit) | all roles |
| GET | `/api/assessments`, `/api/assessments/{id}`, `/api/assessments/{id}/report.pdf` | all roles |
| GET | `/api/dashboard/summary` | all roles |
| GET/POST/PATCH | `/api/users`, `/api/users/{id}` · GET `/api/audit-logs` | admin |

There are deliberately **no** endpoints to edit or delete a screening.
