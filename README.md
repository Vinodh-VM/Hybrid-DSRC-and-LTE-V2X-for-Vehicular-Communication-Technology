This project implements a Hybrid Vehicular Communication System that integrates:

DSRC (Dedicated Short Range Communication)

LTE-V2X (Cellular V2X)

Hybrid Digital Twin Architecture (Simulation + Hardware)

The system supports:

V2V (Vehicle-to-Vehicle)

V2I (Vehicle-to-Infrastructure)

V2X (Vehicle-to-Everything)

It combines SUMO-based traffic simulation with real hardware prototypes (ESP32-based vehicles) to create a scalable and realistic vehicular communication framework aligned with future 6G-enabled intelligent transportation systems.


Simulation Regions (Karnataka)

The system imports real-world OpenStreetMap (OSM) data into SUMO for three types of environments:

Region Type	Location	Scenario
🏙 Urban	Central Silk Board, Bengaluru	Dense traffic + intersections
🛣 Highway	NH48 Stretch	High-speed vehicular mobility
🌾 Rural	Nandi Hills Region	Low-density mobility

Each environment supports dynamic vehicle injection, congestion modelling, and communication performance testing.


Key Features
🚘 1. Vehicle Simulation

Dynamic vehicle generation in SUMO

Ambulance prioritization support

Real-time movement updates

Congestion-aware traffic modelling

🔐 2. Trusted vs Untrusted Vehicles

Green ✔️ = Trusted

Red ❌ = Untrusted

Trust stored in backend database (SQLAlchemy)

Supports digital signature verification (ECDSA)

🚨 3. Collision Detection & Alerts

Automatic collision detection via SUMO

Real-time collision logs

Critical alerts forwarded to:

All vehicles within 300 meters

All nearby infrastructure nodes

Alert propagation via secure encrypted channels

🏥 4. Emergency Vehicle Priority

Ambulances receive:

Higher communication priority

Dedicated bandwidth slice

Faster alert propagation

🔐 5. Secure Communication Layer

JWT-based authentication

AES-GCM encryption for alerts

ECDSA digital signatures

TLS-secured MQTT (for hardware nodes)


