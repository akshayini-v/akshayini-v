<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/header-dark.svg">
  <img alt="Akshayini. Student developer working on security, health data and networks." src="assets/header-light.svg" width="840">
</picture>

I'm a student. Most of what I build comes out of coursework and hackathons, and I take those projects further than I need to: real cryptography instead of a mock, a trained model instead of hard-coded rules, a database that survives a restart.

Right now I spend most of my time on cryptography and network security, computer vision for physical spaces, and clinical data tools.

## Projects

### [NetX](https://github.com/akshayini-v/netx)

File transfer where the server never sees a readable file. I built it for my Cryptography and Network Security course with Flask and React.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/netx-dark.svg">
  <img alt="NetX transfer: AES-256-GCM encryption, RSA-OAEP key wrap, Ed25519 signature, SHA-256 check on the receiver." src="assets/netx-light.svg" width="840">
</picture>

Each transfer gets a fresh AES-256-GCM key. The key is wrapped with the receiver's RSA public key, and the sender signs the file's fingerprint with Ed25519. Private keys are stored encrypted with scrypt. Every action goes into an audit log that never records a key or a password.

### GlucoTrack

Diabetes risk screening and patient follow-up for hospital staff. A logistic regression model trained on the Pima Indians Diabetes dataset gives the score, and doctors, staff and admins each get their own view. Patient history is drawn as SVG charts, and the app exports PDF reports. It runs on React, FastAPI and SQLite. It's a research prototype, not a medical device.

### [Campus AI Access](https://github.com/akshayini-v/campus-Ai-access)

The CCTV module for a smart campus hackathon project. A YOLO model counts the people in each camera frame, raises an alert when a space gets too crowded, and logs a timestamped event when someone walks into a restricted zone.

### [Visual Synth Sequencer](https://github.com/akshayini-v/visual-synth-sequencer)

A 16-step sequencer in Java Swing. The sine and square waves are generated in code with `javax.sound.sampled`, so it ships with no audio files.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/sequencer-dark.svg">
  <img alt="A 16-step sequencer pattern with a playhead sweeping across it." src="assets/sequencer-light.svg" width="840">
</picture>

## What I work with

| | |
|---|---|
| Languages | Python, Java, JavaScript, C++, SQL |
| Web | FastAPI, Flask, React, Vite |
| Data and ML | scikit-learn, YOLO, Jupyter, Streamlit |
| Security and networking | AES-GCM, RSA-OAEP, Ed25519, scrypt, Cisco Packet Tracer |
| Other tools | SQLite, Java Swing, VirtualBox, Ollama |

<sub>The animations are hand-written SVG in this repo. They stop when your system has reduce motion turned on.</sub>
