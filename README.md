# RasoiVoice — Voice-First Kitchen & Tiffin Assistant

RasoiVoice is a hands-free, voice-first kitchen and business assistant built for home-based tiffin (dabba) makers in India. It allows cooks to manage last-minute WhatsApp order changes, track live roti counts, update order statuses, and check monthly pending dues without touching their phone with atta- or oil-covered hands.

## Key Features
- **Kitchen Live Mode:** Real-time counter for Total Rotis, Active Tiffins, No-Onion/Jain meals, and Packed orders.
- **Voice-First Hinglish Control:** Speak naturally in Hindi, Hinglish, or English (e.g., *"Verma ji ke 2 extra roti add karo"*, *"Priya aur Rahul ka dabba pack ho gaya"*).
- **Simulated WhatsApp Flow:** Test incoming customer changes read aloud automatically with voice confirmation.
- **Interactive Business AI:** Ask *"Kal ke liye kitna atta aur pyaaz lagega?"* or *"Is mahine kitna paisa baaki hai?"*
- **Noise & Financial Safety:** Includes a noise guard, confirmation prompt for unusually high quantities (e.g., 20 extra rotis), and a one-tap **Undo Last Action** button.
- **Zero-Key Startup:** Runs immediately using the browser Web Speech API, with an optional Wispr Flow API key setting in the UI.

## How to Run with Docker (One Command)
```bash
docker compose up --build