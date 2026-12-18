# 🩸 GiveBeat

### Connecting Blood Donors, Hospitals and Communities

GiveBeat is a technology-driven blood donation and emergency coordination platform designed to connect donors, hospitals, blood banks and community organizations through a unified system.

The platform aims to simplify blood request management, improve donor coordination and strengthen trust through structured verification workflows.

## 🌟 Key Features

### 1. Donor Portal

- Donor registration and login.
- Donor profile management.
- Blood group and location-based matching.
- Donation activity tracking.
- Emergency request notifications.

### 2. Hospital Portal

- Hospital registration and onboarding.
- Submit blood and component requests.
- Manage request status.
- Upload supporting verification documents.
- Coordinate with eligible donors and blood banks.

### 3. Blood Bank Portal

- Blood bank registration.
- Manage blood bank information.
- Coordinate blood availability and requests.

### 4. Organization & Community Portal

- Organization registration.
- Blood donation camp management.
- Community engagement.
- Volunteer coordination.

### 5. GiveBeat Trust Engine

GiveBeat incorporates a verification workflow designed to improve platform reliability.

It combines:

- AI-assisted document analysis.
- Backend validation rules.
- Structured application verification.
- Risk identification.
- Escalation of exceptional cases for human review.

AI-assisted verification is not treated as infallible. Important decisions require appropriate validation and oversight.

### 6. Synthetic Demonstration Dataset

The project includes a synthetic dataset to demonstrate platform functionality without relying on real donor or patient records.

## 🛠️ Technology Stack

**Frontend**

- React
- TypeScript
- Vite
- Tailwind CSS
- Lucide React

**Backend**

- Node.js
- Express.js
- TypeScript

**AI Integration**

- Google Gemini API

**Data Storage**

- Local JSON-based storage for the current prototype.

## 🚀 Getting Started

### Prerequisites

- Node.js
- npm
- Git

### Installation

Clone the repository:

```bash
git clone https://github.com/sapratheeksha/giveBeat.git
```

Navigate into the project:

```bash
cd giveBeat
```

Install dependencies:

```bash
npm install
```

Configure environment variables using a local `.env` file. Refer to `.env.example` for the required variable names.

Start the development server:

```bash
npm run dev
```

Open the local address displayed in your terminal.

## 🔐 Security & Privacy

- Never commit API keys, passwords or environment files.
- Private application data and uploaded documents must remain outside version control.
- The project uses synthetic demonstration data.
- AI verification outputs should not be treated as guaranteed decisions.

## ⚠️ Project Status

GiveBeat is currently a prototype developed for academic demonstration and further development.

It is not intended for real-world medical operations or emergency blood coordination.

Production use would require additional security testing, reliable persistent storage, privacy safeguards and operational validation.

## 🎯 Vision

To build a more connected, transparent and trustworthy blood donation ecosystem where technology helps hospitals, donors, blood banks and communities coordinate more effectively.

---

**GiveBeat — Every Connection Can Make a Difference.**
