# CloudFolio

CloudFolio is a serverless cloud resume builder and portfolio sharing web application powered by AWS (API Gateway, AWS Lambda, and DynamoDB). It lets students and working professionals build, score, customize, export, and share resumes with community feedback.

## Features

- **Authentication & Account Management** (`login.html`, `register.html`, `auth.html`, `my-account.html`)
  - Create an account as a **Student** or **Working Professional** with full name, contact number, email, and password.
  - Seamless in-place switching between Sign Up and Log In panels with automated Motion.dev visuals (including a festive dancing Santa & Christmas tree in Christmas mode).
  - Manage profile details (`Email Address`, `Phone Number`, and `Role`) in **My Account**, update password (verified against the current password), or delete the account.

- **Resume Builder & Multi-Format PDF Export** (`builder.html`, `js/builder.js`)
  - Live sticky preview that automatically scales to fit the viewport beside the editor form.
  - One-click **Load example** for quick previewing and testing.
  - **Download PDF** with selectable page aspect ratios: `A4 Portrait`, `US Letter Portrait`, `A4 Landscape`, `US Legal Portrait`, `Widescreen 16:9`, and `Square 1:1`.

- **Four Theme-Aware Resume Templates** (`templates.html`, `js/templates.js`, `css/tpl-*.css`)
  - **Modern Executive** (`tpl-tech.css`) — Space Grotesk executive banner with two-column split.
  - **Classic Heritage** (`tpl-classic.css`) — Playfair Display editorial serif with double accent rules.
  - **Creative Studio** (`tpl-creative.css`) — Outfit display typography with a vertical accent spine and timeline markers.
  - **Elegant Minimal** (`tpl-minimal.css`) — IBM Plex architectural rows with hairline dividers.
  - All templates adapt across **Light**, **Dark**, and **Christmas** modes and print cleanly on white paper.

- **ATS Score Checker** (`js/ats.js`)
  - Evaluates resume completeness, measurable impact, action verbs, and keyword/skills coverage from both **My Resumes** and the **Resume Builder**.

- **My Resumes Workspace** (`dashboard.html`)
  - Filter by `All`, `Public`, or `Private`, sort, search resumes, preview, run ATS checks, switch templates, toggle visibility, view visitor feedback, and delete resumes.

- **Community & Feedback** (`explore.html`, `feedback.html`, `support.html`)
  - Browse public resumes with dictionary-ranked search, role filtering, view counts, and visitor feedback.
  - Submit platform feedback and browse the self-serve Support FAQ.

- **Themes & Navigation** (`js/app.js`, `js/navbar.js`, `css/style.css`)
  - **Light**, **Dark**, and **Christmas** themes (with animated snow canvas).
  - Persistent App-Shell navigation that keeps the header and background static while swapping page contents.
  - Custom grouped dropdown menus with keyboard shortcuts (`Alt+H`, `Alt+R`, `Alt+C`, `Alt+A`, `Alt+S`, `Alt+F`, `Alt+Q`).

## Project Structure

```text
cloud-resume-builder/
├── backend/
│   ├── check_dynamodb.py
│   ├── lambda_function.py       # AWS Lambda API handler (Auth, Account, Resumes, Feedback)
│   ├── requirements.txt         # Python dependencies (boto3)
│   ├── test_backend.py
│   └── test_lambda_handler.py   # Unit tests for Lambda handlers
├── frontend/
│   ├── assets/                  # Brand SVG icons & favicon
│   ├── css/
│   │   ├── style.css            # Global theme tokens, layout, navigation, dropdowns & footer
│   │   ├── my-account.css       # My Account page styles
│   │   ├── support.css          # Support FAQ styles
│   │   ├── tpl-tech.css         # Modern Executive template
│   │   ├── tpl-classic.css      # Classic Heritage template
│   │   ├── tpl-creative.css     # Creative Studio template
│   │   └── tpl-minimal.css      # Elegant Minimal template
│   ├── js/
│   │   ├── app.js               # API helper, toasts, themes, snow, App-Shell router, custom selects
│   │   ├── ats.js               # ATS resume scoring engine & modal
│   │   ├── auth-forms.js        # Login & registration form validation and handlers
│   │   ├── auth-hero.js         # Motion.dev auth side visuals
│   │   ├── builder.js           # Live resume builder, viewport fitting & PDF export
│   │   ├── feedback.js          # Platform feedback submission
│   │   ├── home-motion.js       # Homepage Motion.dev animations
│   │   ├── my-account.js        # Profile editing, password update & account deletion
│   │   ├── navbar.js            # Header navigation, shortcuts, logout & copyright badge
│   │   ├── public-resumes.js    # Public resume fetching, caching & modal viewer
│   │   ├── support.js           # FAQ accordion interactions
│   │   └── templates.js         # Template gallery & demo previews
│   ├── auth.html
│   ├── builder.html
│   ├── dashboard.html
│   ├── explore.html
│   ├── feedback.html
│   ├── index.html
│   ├── login.html
│   ├── my-account.html
│   ├── register.html
│   ├── support.html
│   └── templates.html
└── README.md
```

## Backend API Routes (`backend/lambda_function.py`)

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/register` | Register a new user account |
| `POST` | `/login` | Authenticate user and issue session token |
| `GET` | `/account/profile` | Fetch signed-in user profile |
| `PUT` | `/account/profile` | Update email, phone number, or role |
| `PUT` | `/account/password` | Change password (requires current password) |
| `DELETE` | `/account` | Delete user account and associated data |
| `POST` | `/resumes` | Create a new resume |
| `GET` | `/resumes/my` | List resumes owned by the signed-in user |
| `PUT` | `/resumes/update` | Update an existing resume |
| `DELETE` | `/resumes/delete` | Delete a resume |
| `PUT` | `/resumes/visibility` | Toggle resume `Public` / `Private` visibility |
| `GET` | `/resumes/public` | List public resumes for Community |
| `POST` | `/resumes/feedback` | Submit resume or platform feedback |
| `GET` | `/resumes/feedback` | Fetch feedback for an owner's resume |
| `DELETE` | `/resumes/feedback` | Delete a feedback entry |
| `POST` | `/resumes/view` | Increment public resume view counter |

## Running Locally

### Frontend

Serve the `frontend/` directory over HTTP so App-Shell navigation and ES modules work cleanly:

```powershell
cd frontend
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

### Backend Unit Tests

```powershell
python -m unittest discover -s backend -t backend -p "test_lambda_handler.py"
```

## Developers

- Sangita Sinha
- Sayantika Gupta
- Mridul Saha
- Namrata Das
- Rupam Majumder

*Powered by AWS*
