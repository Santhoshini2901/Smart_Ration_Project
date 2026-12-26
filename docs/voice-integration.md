# Telephony & AI Voice Assistant Integration

## 1. Design Principles
The voice interface allows any citizen to use an ordinary mobile or landline call without an internet connection or smartphone application.

### Honest Integration Boundaries
- **Offline / Local Demo Mode**: The application includes a deterministic voice conversation simulator that connects to the exact same FastAPI services, models, and SQLite database. It requires zero cloud credentials and works 100% offline.
- **Live Cellular Telephony Requirements**: Receiving calls from the public telephone network requires:
  1. A purchased virtual phone number (e.g. from Twilio or Exotel).
  2. Publicly accessible HTTPS webhook URL (e.g. via ngrok or cloud hosting).
  3. Valid provider account credentials configured in `.env`.

---

## 2. Telephony Webhook Architecture (Twilio & Exotel Compatible)
When an incoming call is received by the telephony provider:
1. Provider issues an HTTP POST request to `/api/voice/webhook/incoming`.
2. Backend creates a session and returns a TwiML XML response with speech prompts and DTMF options:
   - "தமிழுக்கு 1ஐ அழுத்தவும்" / "Press 2 for English".
3. Beneficiary's choice routes to `/api/voice/process`.
4. The backend intent classifier matches one of the allowlisted intents:
   - `CHECK_STOCK`: Reads current live stock from `RationItem`.
   - `FIND_AVAILABLE_SLOT`: Returns slots with remaining capacity.
   - `RATION_REQUEST`: Atomically reserves items and confirms booking.
   - `CHECK_BOOKING`: Reports status of user's appointment.
5. The assistant speaks back the exact booking reference and appointment details.

---

## 3. Bilingual Voice Scripts
- **Tamil (தமிழ்)**:
  - Welcome: *"வணக்கம்! ஸ்மார்ட் ரேஷன் உதவி மையத்திற்கு வரவேற்கிறோம். இன்று உங்களுக்கு எவ்வாறு உதவலாம்?"*
  - Stock: *"தற்போது கடையில் கிடைக்கும் பொருட்கள்: அரிசி 490 கிலோ, சர்க்கரை 100 கிலோ..."*
  - Booking Confirmed: *"உங்கள் முன்பதிவு உறுதி செய்யப்பட்டது. குறிப்பு எண் BK-XXXX..."*
- **English**:
  - Welcome: *"Welcome to Smart Ration Voice Assistance! How can I help you today?"*
  - Stock: *"Currently available ration items: Rice (490 kg), Sugar (100 kg)..."*
  - Booking Confirmed: *"Your booking is confirmed! Reference number is BK-XXXX..."*

---

## 4. Live Telephony Setup Guide (Twilio)
To connect a live cellular telephone line:
1. Create a Twilio account at [twilio.com](https://www.twilio.com).
2. Purchase an Indian local/toll-free phone number or test number.
3. In Twilio Console $\to$ Phone Numbers $\to$ Manage $\to$ Active Numbers:
   - Set Voice Webhook URL: `https://your-public-domain.com/api/voice/webhook/incoming`
   - Set HTTP Method: `HTTP POST`.
4. Update `backend/.env`:
   ```ini
   TELEPHONY_PROVIDER="twilio"
   TELEPHONY_NUMBER_VERIFIED=True
   SERVICE_PHONE_NUMBER="+91XXXXXXXXXX"
   TELEPHONY_WEBHOOK_BASE_URL="https://your-public-domain.com"
   TWILIO_ACCOUNT_SID="ACXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
   TWILIO_AUTH_TOKEN="your_twilio_auth_token"
   TWILIO_PHONE_NUMBER="+91XXXXXXXXXX"
   ```
5. Restart the backend.
