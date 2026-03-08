# SpendSense: The AI Financial Copilot for Gen-Z

## 1. Project Overview & Description
**SpendSense** is a fully functional, mobile-first Personal Finance Intelligence platform designed specifically to break the mold of traditional, boring budgeting apps. Traditional finance apps act as passive ledgers—they wait for you to type in expenses and show you a pie chart at the end of the month. 

SpendSense flips this paradigm. It acts as an **active, real-time financial guardian**. It tracks your spending passively through WhatsApp webhooks, evaluates your purchases *before* you make them using location data, brutally roasts your bad spending habits, and uses predictive AI to forecast your upcoming life events. 

Built with a sleek, minimalist "Notion-style" dark/pastel aesthetic, it replaces complex spreadsheets with conversational AI, voice logging, and social shareability.

---

## 2. Full Feature Breakdown & How They Work

### 🧠 Core AI Intelligence & Analytics

#### A. Smart Spend Radar (Real-Time Decision Assistant)
* **The Problem:** Young people make impulsive purchases without calculating how it affects their monthly budget.
* **How It Works:** 
  1. Opens a live Radar dashboard that uses HTML5 `navigator.geolocation` to instantly detect what commercial zone you are standing in (e.g., "Starbucks" or "LuLu Mall").
  2. It connects to the backend via Server-Sent Events (SSE). When you text an expense to the Twilio WhatsApp bot, the Radar instantly intercepts it without a page refresh.
  3. The OpenAI engine cross-references this intended purchase against your remaining monthly budget.
  4. It returns an **Instant Spend Risk Alert**, a **Budget Impact Meter** (e.g. "Consumes 20% of your remaining limit"), detects if this is an impulse anomaly, and suggests **Cheaper Local Alternatives.**

#### B. Sarcastic Roast Mode & Gen-Z Money Personalities (`/insights`)
* **How it Works:** Instead of providing a boring mathematical breakdown, the AI analyzes your entire ledger to assign you a customized, humorous "Money Personality" (e.g., *Midnight Swiggy Warrior* or *Delusional CEO*). It then generates a brutally honest, comedic "Roast" of your spending habits, turning financial reality checks into highly engaging, shareable content.

#### C. Life Event Prediction AI (`/insights`)
* **How it Works:** The AI scans your transaction history for behavioral clues (e.g., buying flight tickets, paying exam fees, or increased shopping). From these clues, it mathematically predicts upcoming life events (e.g., "Upcoming Goa Trip" or "Final Exams"). It then proactively generates a customized **Micro-Budget** explicitly tailored to help you survive that exact event.

#### D. Invisible Expense Detector (`/insights`)
* **How it Works:** Student users often forget about random subscriptions. This AI engine silently parses your aggregated logs to hunt down recurring payments and calculates how much they are draining you annually. It also flags highly unusual anomalies ("You spent 400% more on Coffee this week than normal").

#### E. Native AI Financial Copilot (`/copilot`)
* **How it Works:** A fully functional ChatGPT-style chat interface natively embedded in the app. It holds context of your entire financial database. You can ask it natural language questions like *"How much money can I safely spend this weekend?"* or *"Analyze my food expenses for November"* and it will instantly query your PostgreSQL database, run the math, and reply conversationally.

#### F. AI Goal Planner & Trajectory Engine (`/insights`)
* **How it Works:** You tell the AI what you want to buy (e.g., "A PlayStation 5 for ₹45,000 in 3 months"). The AI analyzes your existing expense categories, identifies where you are bleeding money, and formulates a strict, customized 3-step action plan to reach that specific goal. 

#### G. Security & Fraud Dashboard
* **How it Works:** The Node.js backend runs an algorithmic scan across your transactions to detect duplicate merchant/amount pairs occurring within 24 hours (accidental double swipes) or extremely suspicious outlier purchases. If triggered, it renders a bold red security alert right on the main dashboard.

---

### ⚡ Frictionless Data Logging

#### A. Zero-Type Voice Logging (`/upload`)
* **How it Works:** Integrates the browser's native `MediaRecorder` API to capture the user's voice. You simply hold the mic button and say, *"I just spent 800 rupees on pizza and drinks with Rahul."* The audio is sent to OpenAI Whisper (or parsed by a text pipeline) to automatically extract the Amount, Merchant, and Category, logging it instantly without typing a single number.

#### B. WhatsApp Sync (Passive Tracking)
* **How it Works:** SpendSense integrates securely with Twilio Webhooks. Users can simply forward bank SMS alerts or type *"Spent 500 at Zara"* into WhatsApp. The backend webhook receives the message, uses RegEx and OpenAI to parse the data, saves it to the database, and broadcasts a live SSE event to instantly update the Web Dashboard. 

#### C. Receipt Smart Scan (OCR)
* **How it Works:** Users can snap a photo of a physical receipt or upload a screenshot of a Google Pay success screen. The system passes the image to OpenAI Vision to accurately read the text, extract the final total, and log the merchant name. 

---

### 🤝 Social, Squads & Gamification

#### A. Enterprise Bill Splitting (`/split`)
* **How it Works:** Located inside the Squads tab or via any existing transaction. Instead of splitting a bill blindly "50/50", users upload a receipt. The AI extracts every individual line item (e.g., "Burger - ₹200", "Coke - ₹50"). Users then select exactly which friend ate which item. The system calculates their exact subtotal plus their proportional share of the tax/tip. 
* Once calculated, the backend dispatches automated Twilio SMS/WhatsApp messages to the friends, clearly explaining exactly what they owe and for what specific items.

#### B. Squads Leaderboard (`/squads`)
* **How it Works:** A social dashboard where users can see grouped activities. It includes a gamified graphical leaderboard to encourage friendly competition regarding who is saving the most or adhering to their budgets effectively.

#### C. Viral SpendSense Wrapped (`/wrapped`)
* **How it Works:** Inspired by Spotify Wrapped, this is an immersive, full-screen, tap-to-advance slideshow. It uses stunning neo-brutalist neon gradients to present the user's "Top Highlight Metrics" (e.g., Top Category, Busiest Spending Day). 
* **Shareability:** It utilizes the native `navigator.share` Web API. When a user reaches the final "Personality & Roast" slide, they can tap a button that instantly opens their native OS sharing menu to blast their financial roast to their Instagram Story or WhatsApp friends.

---

## 3. Technology Stack

* **Frontend:** Next.js 14, React, Tailwind CSS, Lucide Icons (PWA & Mobile-First).
* **Backend:** Node.js, Express, TypeScript.
* **Database & ORM:** PostgreSQL managed via Prisma ORM.
* **Artificial Intelligence:** OpenAI GPT-4o-mini (Text, Parsing, Roasts, Radar evaluations) & Whisper/Vision integration capabilities.
* **External APIs:** 
  * Twilio (WhatsApp Webhook Interception & Outbound SMS Reminders).
  * HTML5 Geolocation & OpenStreetMap Nominatim (Free Reverse Geocoding).
* **Real-Time Data:** Server-Sent Events (SSE) native streams.
