class Simulation {
    constructor() {
        this.canvas = document.getElementById('simulation-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.vehicles = [];
        this.trafficLights = {
            north: 'red',
            south: 'red',
            east: 'green',
            west: 'red'
        };
        this.events = [];
        this.animationId = null;
        this.isRunning = false;
        this.emergencyActive = false;
        this.selectedVehicleId = null;
        
        this.vehicleImages = {};
        this.loadImages();
        
        this.initEventListeners();
        this.setupEnvironment();
        this.getInitialVehicles();
    }

    setupEnvironment() {
        this.buildings = [
            { x: 50, y: 50, width: 250, height: 180, color: '#2c3e50', label: 'Control Center' },
            { x: 700, y: 60, width: 250, height: 190, color: '#34495e', label: 'Residential' },
            { x: 60, y: 700, width: 260, height: 180, color: '#2d4053', label: 'Commercial' },
            { x: 700, y: 700, width: 240, height: 170, color: '#1f2d3a', label: 'Data Hub' }
        ];

        const treeBands = [
            { x1: 320, x2: 680, y: 40 },
            { x1: 320, x2: 680, y: 960 },
            { y1: 320, y2: 680, x: 40 },
            { y1: 320, y2: 680, x: 960 }
        ];

        this.trees = [];
        for (let x = treeBands[0].x1; x <= treeBands[0].x2; x += 70) {
            this.trees.push({ x, y: treeBands[0].y });
            this.trees.push({ x, y: treeBands[1].y });
        }
        for (let y = treeBands[2].y1; y <= treeBands[2].y2; y += 70) {
            this.trees.push({ x: treeBands[2].x, y });
            this.trees.push({ x: treeBands[3].x, y });
        }
    }
    
    loadImages() {
        const types = ['Motorcycle', 'Sedan', 'SUV', 'Truck', 'Ambulance', 'Bus'];
        types.forEach(type => {
            const img = new Image();
            img.onerror = () => {
                console.log(`Image for ${type} not found, using colored rectangle`);
            };
            img.src = `/static/images/vehicles/${type.toLowerCase()}.png`;
            this.vehicleImages[type] = img;
        });
        
        this.trafficLightImages = {
            red: new Image(), yellow: new Image(), green: new Image()
        };
        
        Object.keys(this.trafficLightImages).forEach(color => {
            this.trafficLightImages[color].onerror = () => {
                console.log(`Traffic light image for ${color} not found`);
            };
            this.trafficLightImages[color].src = `/static/images/traffic_elements/${color}_light.png`;
        });
        // Building images
this.buildingImages = {
    control: new Image(),
    residential: new Image(),
    commercial: new Image(),
    park: new Image()
};

this.buildingImages.control.src = "/static/images/buildings/control_center.png";
this.buildingImages.residential.src = "/static/images/buildings/residential.png";
this.buildingImages.commercial.src = "/static/images/buildings/commercial.png";
this.buildingImages.park.src = "/static/images/buildings/park.png";

// Load new tree images
this.treeImages = {
    orange: new Image(),
    green: new Image()
};

    this.treeImages.green.src = "/static/images/environment/green_tree.png";
    this.treeImages.orange.src = "/static/images/environment/orange_tree.png";


    }
    
    initEventListeners() {
        // Simulation control buttons
        document.getElementById('start-btn').addEventListener('click', () => this.startSimulation());
        document.getElementById('stop-btn').addEventListener('click', () => this.stopSimulation());
        document.getElementById('clear-btn').addEventListener('click', () => this.clearAllVehicles());
        
        // Add vehicles buttons
        document.getElementById('add-north-btn').addEventListener('click', () => this.addVehiclesNorth());
        document.getElementById('add-south-btn').addEventListener('click', () => this.addVehiclesSouth());
        document.getElementById('add-east-btn').addEventListener('click', () => this.addVehiclesEast());
        document.getElementById('add-west-btn').addEventListener('click', () => this.addVehiclesWest());
        
        // Add ambulance buttons
        document.getElementById('ambulance-north-btn').addEventListener('click', () => this.addAmbulanceNorth());
        document.getElementById('ambulance-south-btn').addEventListener('click', () => this.addAmbulanceSouth());
        document.getElementById('ambulance-east-btn').addEventListener('click', () => this.addAmbulanceEast());
        document.getElementById('ambulance-west-btn').addEventListener('click', () => this.addAmbulanceWest());
        
        this.canvas.addEventListener('click', (e) => this.handleCanvasClick(e));
    }

    async handleCanvasClick(event) {
        await this.fetchSnapshot();

        const rect = this.canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const vehicle = this.selectVehicle(x, y);

        if (vehicle) {
            this.showInstantDsrcMessage(vehicle);
        }
    }

    async showInstantDsrcMessage(vehicle) {
        const messagePresets = [
            { type: 'alert', detail: 'Ambulance approaching from behind', urgency: 'high' },
            { type: 'warning', detail: 'Crash detected 100m ahead', urgency: 'high' },
            { type: 'info', detail: 'Heavy traffic eastbound in 200m', urgency: 'medium' },
            { type: 'status', detail: 'Road clear, maintain speed', urgency: 'low' },
            { type: 'priority', detail: 'Yield to emergency convoy', urgency: 'high' },
            { type: 'weather', detail: 'Slippery surface detected nearby', urgency: 'medium' },
        ];

        const preset = messagePresets[Math.floor(Math.random() * messagePresets.length)];
        const payload = {
            ...preset,
            generated_at: new Date().toISOString(),
            source: 'DSRC demo',
        };

        try {
        const response = await fetch('/dsrc/v2v/broadcast', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    sender_id: vehicle.id,
                    payload,
                auto_record: false,
                }),
            });

            if (!response.ok) {
                throw new Error('DSRC broadcast failed');
            }

            await this.fetchSnapshot();
        } catch (error) {
            console.error('Error generating DSRC demo message:', error);
        }
    }

    async fetchSnapshot() {
        try {
            const response = await fetch('/get_simulation_state');
            if (!response.ok) throw new Error('Unable to fetch latest state');
            const state = await response.json();
            this.updateFromState(state);
        } catch (error) {
            console.error('Error fetching snapshot:', error);
        }
    }
    
    async getInitialVehicles() {
        try {
            const response = await fetch('/get_vehicle_data?count=20');
            const vehicles = await response.json();
            this.setVehicles(vehicles);
        } catch (error) {
            console.error('Error fetching vehicle data:', error);
            this.createFallbackVehicles();
        }
    }
    
    createFallbackVehicles() {
        const vehicleTypes = ['Sedan', 'SUV', 'Motorcycle', 'Truck', 'Bus'];
        const directions = ['north', 'south', 'east', 'west'];
        
        for (let i = 0; i < 12; i++) {
            const vehicle = {
                id: `V${i.toString().padStart(3, '0')}`,
                type: vehicleTypes[Math.floor(Math.random() * vehicleTypes.length)],
                speed: Math.random() * 70 + 30,
                communication_mode: ['V2V', 'V2I', 'V2X'][Math.floor(Math.random() * 3)],
                slice_type: ['eMBB', 'URLLC', 'mMTC'][Math.floor(Math.random() * 3)],
                signal_strength: Math.random() * -30 - 60,
                allocated_bandwidth: Math.random() * 200 + 100,
                latency: Math.random() * 50 + 10,
                throughput: Math.random() * 150 + 50 // Add random throughput
            };
            
            const direction = directions[i % 4];
            let x, y;
            
            if (direction === 'north') {
                x = Math.random() * 200 + 400;
                y = 800 + Math.random() * 100;
            } else if (direction === 'south') {
                x = Math.random() * 200 + 400;
                y = 100 - Math.random() * 100;
            } else if (direction === 'east') {
                x = 100 - Math.random() * 100;
                y = Math.random() * 200 + 400;
            } else {
                x = 800 + Math.random() * 100;
                y = Math.random() * 200 + 400;
            }
            
            vehicle.x = x;
            vehicle.y = y;
            vehicle.direction = direction;
            vehicle.originalSpeed = vehicle.speed;
            vehicle.status = 'moving';
            vehicle.statusReason = 'Clear road ahead';
            
            this.vehicles.push(vehicle);
        }
    }
    
    setVehicles(vehicles) {
        this.vehicles = vehicles.map(vehicle => {
            const direction = ['north', 'south', 'east', 'west'][Math.floor(Math.random() * 4)];
            let x, y;
            
            if (direction === 'north') {
                x = Math.random() * 200 + 400;
                y = 800 + Math.random() * 100;
            } else if (direction === 'south') {
                x = Math.random() * 200 + 400;
                y = 100 - Math.random() * 100;
            } else if (direction === 'east') {
                x = 100 - Math.random() * 100;
                y = Math.random() * 200 + 400;
            } else {
                x = 800 + Math.random() * 100;
                y = Math.random() * 200 + 400;
            }
            
            // Add random bandwidth and throughput if not present
            if (!vehicle.allocated_bandwidth) {
                vehicle.allocated_bandwidth = Math.random() * 200 + 100;
            }
            if (!vehicle.throughput) {
                vehicle.throughput = Math.random() * 150 + 50;
            }
            if (!vehicle.latency) {
                vehicle.latency = Math.random() * 50 + 10;
            }
            
            return {
                ...vehicle,
                x,
                y,
                direction,
                originalSpeed: vehicle.speed,
                status: 'moving',
                statusReason: 'Clear road ahead'
            };
        });
    }
    
    async startSimulation() {
        if (this.isRunning) return;
        
        try {
            const response = await fetch('/start_simulation');
            if (!response.ok) throw new Error('Network response was not ok');
            
            this.isRunning = true;
            document.getElementById('start-btn').disabled = true;
            document.getElementById('stop-btn').disabled = false;
            this.animate();
            this.pollSimulationState();
        } catch (error) {
            console.error('Error starting simulation:', error);
            alert('Error starting simulation: ' + error.message);
        }
    }
    
    async stopSimulation() {
        if (!this.isRunning) return;
        
        try {
            const response = await fetch('/stop_simulation');
            if (!response.ok) throw new Error('Network response was not ok');
            
            this.isRunning = false;
            document.getElementById('start-btn').disabled = false;
            document.getElementById('stop-btn').disabled = true;
            cancelAnimationFrame(this.animationId);
        } catch (error) {
            console.error('Error stopping simulation:', error);
            alert('Error stopping simulation: ' + error.message);
        }
    }
    
    async clearAllVehicles() {
        try {
            const response = await fetch('/clear_all_vehicles');
            if (!response.ok) throw new Error('Network response was not ok');
            console.log('All vehicles cleared');
        } catch (error) {
            console.error('Error clearing vehicles:', error);
            alert('Error clearing vehicles: ' + error.message);
        }
    }
    
    async addVehiclesNorth() {
        try {
            const response = await fetch('/add_vehicles_north');
            if (!response.ok) throw new Error('Network response was not ok');
            console.log('Vehicles added to north');
        } catch (error) {
            console.error('Error adding vehicles to north:', error);
            alert('Error adding vehicles: ' + error.message);
        }
    }
    
    async addVehiclesSouth() {
        try {
            const response = await fetch('/add_vehicles_south');
            if (!response.ok) throw new Error('Network response was not ok');
            console.log('Vehicles added to south');
        } catch (error) {
            console.error('Error adding vehicles to south:', error);
            alert('Error adding vehicles: ' + error.message);
        }
    }
    
    async addVehiclesEast() {
        try {
            const response = await fetch('/add_vehicles_east');
            if (!response.ok) throw new Error('Network response was not ok');
            console.log('Vehicles added to east');
        } catch (error) {
            console.error('Error adding vehicles to east:', error);
            alert('Error adding vehicles: ' + error.message);
        }
    }
    
    async addVehiclesWest() {
        try {
            const response = await fetch('/add_vehicles_west');
            if (!response.ok) throw new Error('Network response was not ok');
            console.log('Vehicles added to west');
        } catch (error) {
            console.error('Error adding vehicles to west:', error);
            alert('Error adding vehicles: ' + error.message);
        }
    }
    
    async addAmbulanceNorth() {
        try {
            const response = await fetch('/add_ambulance_north');
            if (!response.ok) throw new Error('Network response was not ok');
            console.log('Ambulance added to north with priority');
        } catch (error) {
            console.error('Error adding ambulance to north:', error);
            alert('Error adding ambulance: ' + error.message);
        }
    }
    
    async addAmbulanceSouth() {
        try {
            const response = await fetch('/add_ambulance_south');
            if (!response.ok) throw new Error('Network response was not ok');
            console.log('Ambulance added to south with priority');
        } catch (error) {
            console.error('Error adding ambulance to south:', error);
            alert('Error adding ambulance: ' + error.message);
        }
    }
    
    async addAmbulanceEast() {
        try {
            const response = await fetch('/add_ambulance_east');
            if (!response.ok) throw new Error('Network response was not ok');
            console.log('Ambulance added to east with priority');
        } catch (error) {
            console.error('Error adding ambulance to east:', error);
            alert('Error adding ambulance: ' + error.message);
        }
    }
    
    async addAmbulanceWest() {
        try {
            const response = await fetch('/add_ambulance_west');
            if (!response.ok) throw new Error('Network response was not ok');
            console.log('Ambulance added to west with priority');
        } catch (error) {
            console.error('Error adding ambulance to west:', error);
            alert('Error adding ambulance: ' + error.message);
        }
    }
    
    async pollSimulationState() {
        if (!this.isRunning) return;
        
        try {
            const response = await fetch('/get_simulation_state');
            if (!response.ok) throw new Error('Network response was not ok');
            const state = await response.json();
            
            this.updateFromState(state);
            setTimeout(() => this.pollSimulationState(), 1000);
        } catch (error) {
            console.error('Error polling simulation state:', error);
            setTimeout(() => this.pollSimulationState(), 2000);
        }
    }
    
    updateFromState(state) {
        if (state.vehicles) {
            this.vehicles = state.vehicles;
            if (this.selectedVehicleId) {
                const selected = this.vehicles.find(v => v.id === this.selectedVehicleId);
                if (selected) {
                    this.displayVehicleInfo(selected);
                }
            }
        }
        if (state.traffic_lights) this.trafficLights = state.traffic_lights;
        if (state.events) this.events = state.events;
        if (state.emergency_active !== undefined) this.emergencyActive = state.emergency_active;
        
        this.updateTrafficLightsDisplay();
        this.updateEventsDisplay();
        if (!this.isRunning) {
            this.draw();
        }
    }
    
    animate() {
        if (!this.isRunning) return;
        
        this.draw();
        this.animationId = requestAnimationFrame(() => this.animate());
    }
    
    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.drawEnvironment();
        this.drawRoads();
        this.drawVehicles();
        this.drawTrafficLights();
        this.drawIntersection();
    }

    drawEnvironment() {
        // Grass areas around intersection
        this.ctx.save();
        const grassColor = this.ctx.createLinearGradient(0, 0, 0, this.canvas.height);
        grassColor.addColorStop(0, '#a3d977');
        grassColor.addColorStop(1, '#78c66d');
        this.ctx.fillStyle = grassColor;
        this.ctx.fillRect(0, 0, this.canvas.width, 1000);

        // Cut out road areas (horizontal + vertical)
        this.ctx.clearRect(400, 0, 200, 1000);
        this.ctx.clearRect(0, 400, 1000, 200);
        this.ctx.restore();

        // Draw building images
this.ctx.drawImage(
    this.buildingImages.control,
    50, 50,
    250, 250
);

this.ctx.drawImage(
    this.buildingImages.residential,
    700, 50,
    300, 230
);

this.ctx.drawImage(
    this.buildingImages.commercial,
    50, 700,
    250, 250
);

// Park (replaces Data Hub)
this.ctx.drawImage(
    this.buildingImages.park,
    700, 700,
    300, 230
);


        // Draw new orange + green trees
let toggle = 0; // alternate between orange & green

this.trees.forEach(tree => {
    this.ctx.save();
    const img = toggle % 2 === 0 ? this.treeImages.orange : this.treeImages.green;
    toggle++;

    if (img.complete) {
        // Adjust tree size
        const size = 90;
        this.ctx.drawImage(img, tree.x - size/2, tree.y - size/2, size, size);
    }

    this.ctx.restore();
});

    }
    
    drawRoads() {
        this.ctx.fillStyle = '#5d6d7e';
        this.ctx.fillRect(400, 0, 200, 1000);
        this.ctx.fillRect(0, 400, 1000, 200);
        
        this.ctx.strokeStyle = 'white';
        this.ctx.lineWidth = 3;
        this.ctx.setLineDash([30, 20]);
        
        this.ctx.beginPath();
        this.ctx.moveTo(500, 0);
        this.ctx.lineTo(500, 1000);
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.moveTo(0, 500);
        this.ctx.lineTo(1000, 500);
        this.ctx.stroke();
        
        this.ctx.setLineDash([]);
    }
    
    drawIntersection() {
        this.ctx.fillStyle = '#7f8c8d';
        this.ctx.fillRect(400, 400, 200, 200);
        
        this.ctx.strokeStyle = 'white';
        this.ctx.lineWidth = 3;
        
        this.ctx.beginPath();
        this.ctx.moveTo(420, 480);
        this.ctx.lineTo(580, 480);
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.moveTo(420, 520);
        this.ctx.lineTo(580, 520);
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.moveTo(520, 420);
        this.ctx.lineTo(520, 580);
        this.ctx.stroke();
        
        this.ctx.beginPath();
        this.ctx.moveTo(480, 420);
        this.ctx.lineTo(480, 580);
        this.ctx.stroke();
    }
    
    drawVehicles() {
    this.vehicles.forEach(vehicle => {
        const img = this.vehicleImages[vehicle.type];
        const { w: width, h: height } = this.getVehicleSize(vehicle.type);
        
        this.ctx.save();
        this.ctx.translate(vehicle.x, vehicle.y);
        
        // Rotate based on direction
        if (vehicle.direction === 'north') {
            this.ctx.rotate(Math.PI);
        } else if (vehicle.direction === 'east') {
            this.ctx.rotate(Math.PI / 2);
        } else if (vehicle.direction === 'west') {
            this.ctx.rotate(-Math.PI / 2);
        }

        // 🔥 REMOVED COLORED BACKGROUND RECTANGLE
        // (old code)
        // this.ctx.fillStyle = this.getVehicleColor(vehicle.type);
        // this.ctx.fillRect(-width/2, -height/2, width, height);

        // Draw vehicle image only
        if (img && img.complete) {
            this.ctx.drawImage(img, -width/2, -height/2, width, height);
        } else {
            // fallback label if image missing
            this.ctx.fillStyle = 'white';
            this.ctx.font = '8px Arial';
            this.ctx.textAlign = 'center';
            this.ctx.fillText(vehicle.id.substring(0, 4), 0, 0);
        }
        
        // Ambulance emergency lights (kept)
        if (vehicle.type === 'Ambulance') {
            this.ctx.fillStyle = Math.floor(Date.now() / 200) % 2 === 0 ? 'red' : 'blue';
            this.ctx.fillRect(-width/2 + 2, -height/2 + 2, 6, 4);
            this.ctx.fillRect(width/2 - 8, -height/2 + 2, 6, 4);
        }
        
        this.ctx.restore();
        
        // Keep labels and badges exactly as they were
        this.drawVehicleLabel(vehicle);
        this.drawTrustBadge(vehicle);
        if (this.selectedVehicleId === vehicle.id) {
            this.drawSelectionRing(vehicle);
        }
    });
}
    
    drawVehicleLabel(vehicle) {
        this.ctx.save();
        this.ctx.translate(vehicle.x, vehicle.y - 25);
        
        // Label background
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        this.ctx.fillRect(-35, -20, 70, 40);
        
        // Vehicle ID
        this.ctx.fillStyle = 'white';
        this.ctx.font = 'bold 9px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(`${vehicle.id}`, 0, -8);
        
        // Speed
        this.ctx.font = '8px Arial';
        this.ctx.fillText(`Speed: ${Math.round(vehicle.speed)} km/h`, 0, 2);
        
        // Bandwidth and Throughput
        const bandwidth = vehicle.allocated_bandwidth || Math.random() * 200 + 100;
        const throughput = vehicle.throughput || Math.random() * 150 + 50;
        
        this.ctx.fillText(`BW: ${Math.round(bandwidth)} Mbps`, 0, 12);
        this.ctx.fillText(`TP: ${Math.round(throughput)} Mbps`, 0, 22);
        
        this.ctx.restore();
    }

    drawTrustBadge(vehicle) {
        this.ctx.save();
        this.ctx.translate(vehicle.x + 32, vehicle.y - 32);

        const isTrusted = !!vehicle.dsrc_trusted;
        this.ctx.fillStyle = isTrusted ? 'rgba(46, 204, 113, 0.9)' : 'rgba(192, 57, 43, 0.9)';
        this.ctx.beginPath();
        this.ctx.arc(0, 0, 14, 0, Math.PI * 2);
        this.ctx.fill();

        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        if (isTrusted) {
            this.ctx.moveTo(-6, 0);
            this.ctx.lineTo(-1, 6);
            this.ctx.lineTo(7, -6);
        } else {
            this.ctx.moveTo(-6, -6);
            this.ctx.lineTo(6, 6);
            this.ctx.moveTo(-6, 6);
            this.ctx.lineTo(6, -6);
        }
        this.ctx.stroke();

        this.ctx.fillStyle = '#ffffff';
        this.ctx.font = 'bold 10px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(isTrusted ? 'DSRC' : 'UNSAFE', 0, 22);
        this.ctx.restore();
    }

    drawSelectionRing(vehicle) {
        this.ctx.save();
        this.ctx.strokeStyle = '#f39c12';
        this.ctx.lineWidth = 3;
        this.ctx.setLineDash([5, 5]);
        this.ctx.beginPath();
        this.ctx.arc(vehicle.x, vehicle.y, 40, 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.setLineDash([]);
        this.ctx.restore();
    }
    
    getVehicleColor(type) {
        
        const colors = {
            'Motorcycle': '#e74c3c',
            'Sedan': '#3498db',
            'SUV': '#2ecc71',
            'Truck': '#f39c12',
            'Ambulance': '#ff0000',
            'Bus': '#9b59b6'
        };
        return colors[type] || '#95a5a6';
    }
    getVehicleSize(type) {
    switch (type) {
        case 'Motorcycle': 
            return { w: 25, h: 45 };
        case 'Sedan': 
            return { w: 35, h: 65 };
        case 'SUV': 
            return { w: 38, h: 70 };
        case 'Truck': 
            return { w: 50, h: 100 };
        case 'Bus': 
            return { w: 55, h: 130 };
        case 'Ambulance': 
            return { w: 40, h: 80 };
        default: 
            return { w: 40, h: 60 };
    }
}

    
    getStatusColor(status) {
        const colors = {
            'stopped': 'rgba(231, 76, 60, 0.8)',
            'emergency': 'rgba(192, 57, 43, 0.8)',
            'moving': 'rgba(46, 204, 113, 0.8)'
        };
        return colors[status] || 'rgba(149, 165, 166, 0.8)';
    }
    
    drawTrafficLights() {
        this.drawTrafficLight(500, 350, this.trafficLights.north, 'north');
        this.drawTrafficLight(500, 650, this.trafficLights.south, 'south');
        this.drawTrafficLight(350, 500, this.trafficLights.east, 'east');
        this.drawTrafficLight(650, 500, this.trafficLights.west, 'west');
    }
    
    drawTrafficLight(x, y, color, direction) {
        const img = this.trafficLightImages[color];
        const size = 25;
        
        this.ctx.save();
        this.ctx.translate(x, y);
        
        if (direction === 'north') {
            this.ctx.rotate(Math.PI);
        } else if (direction === 'east') {
            this.ctx.rotate(-Math.PI / 2);
        } else if (direction === 'west') {
            this.ctx.rotate(Math.PI / 2);
        }
        
        this.ctx.fillStyle = '#2c3e50';
        this.ctx.fillRect(-3, -size/2, 6, size + 10);
        
        this.ctx.fillStyle = '#34495e';
        this.ctx.fillRect(-size/2, -size/2, size, size * 1.5);
        
        if (img && img.complete) {
            this.ctx.drawImage(img, -size/2, -size/2, size, size);
        } else {
            const colors = ['red', 'yellow', 'green'];
            const radius = size / 6;
            
            colors.forEach((lightColor, index) => {
                this.ctx.beginPath();
                this.ctx.arc(0, -size/4 + index * radius * 2.5, radius, 0, Math.PI * 2);
                
                if (lightColor === color) {
                    this.ctx.fillStyle = lightColor;
                    this.ctx.fill();
                    this.ctx.shadowColor = lightColor;
                    this.ctx.shadowBlur = 10;
                    this.ctx.fill();
                    this.ctx.shadowBlur = 0;
                } else {
                    this.ctx.fillStyle = this.darkenColor(lightColor, 0.7);
                    this.ctx.fill();
                }
                
                this.ctx.strokeStyle = '#2c3e50';
                this.ctx.lineWidth = 1;
                this.ctx.stroke();
            });
        }
        
        this.ctx.restore();
        
        this.ctx.fillStyle = '#2c3e50';
        this.ctx.font = 'bold 12px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(direction.toUpperCase(), x, y + 25);
    }
    
    darkenColor(color, factor) {
        const colorMap = {
            'red': '#7b241c',
            'yellow': '#7d6608',
            'green': '#186a3b'
        };
        return colorMap[color] || color;
    }
    
    selectVehicle(x, y) {
        let selectedVehicle = null;
        let bestScore = Infinity;
        
        this.vehicles.forEach(vehicle => {
            const dx = Math.abs(vehicle.x - x);
            const dy = Math.abs(vehicle.y - y);
            const distance = Math.hypot(dx, dy);
            const withinBounds = dx <= 35 && dy <= 25;
            
            const score = withinBounds ? distance : distance + 40;
            if (distance < 90 && score < bestScore) {
                bestScore = score;
                selectedVehicle = vehicle;
            }
        });
        
        if (!selectedVehicle && this.vehicles.length) {
            selectedVehicle = this.vehicles.reduce((closest, vehicle) => {
                const dist = Math.hypot(vehicle.x - x, vehicle.y - y);
                return dist < closest.dist ? { vehicle, dist } : closest;
            }, { vehicle: null, dist: Infinity }).vehicle;
        }
        
        if (selectedVehicle) {
            this.displayVehicleInfo(selectedVehicle);
            this.highlightVehicle(selectedVehicle);
        }
        return selectedVehicle;
    }
    
    highlightVehicle(vehicle) {
        this.selectedVehicleId = vehicle.id;
        if (!this.isRunning) {
            this.draw();
        }
    }
    
    displayVehicleInfo(vehicle) {
        const infoDiv = document.getElementById('vehicle-info');
        
        const bandwidth = vehicle.allocated_bandwidth || Math.random() * 200 + 100;
        const throughput = vehicle.throughput || Math.random() * 150 + 50;
        const latency = vehicle.latency || Math.random() * 50 + 10;
        const signalStrength = vehicle.signal_strength || Math.random() * -30 - 60;
        const lastMessage = vehicle.dsrc_last_message;
        
        infoDiv.innerHTML = `
            <div class="vehicle-details">
                <h4>🚗 Vehicle ${vehicle.id}</h4>
                <div class="detail-row">
                    <span class="label">Type:</span>
                    <span class="value">${vehicle.type}</span>
                </div>
                <div class="detail-row">
                    <span class="label">Speed:</span>
                    <span class="value">${Math.round(vehicle.speed)} km/h</span>
                </div>
                <div class="detail-row">
                    <span class="label">Status:</span>
                    <span class="value status-${vehicle.status.replace(' ', '-')}">${vehicle.status}</span>
                </div>
                <div class="detail-row trusted-row trusted-${vehicle.dsrc_trusted ? 'yes' : 'no'}">
                    <span class="label">Secure Vehicle:</span>
                    <span class="value">${vehicle.dsrc_trusted ? 'Verified by DSRC ✓' : 'Unverified ✕'}</span>
                </div>
                <div class="detail-row">
                    <span class="label">Reason:</span>
                    <span class="value">${vehicle.statusReason || 'Normal operation'}</span>
                </div>
                <div class="detail-row">
                    <span class="label">Direction:</span>
                    <span class="value">${vehicle.direction}</span>
                </div>
                ${vehicle.dsrc_trusted && lastMessage ? `
                <div class="detail-row">
                    <span class="label">Last Secure Msg:</span>
                    <span class="value">${lastMessage.type || 'custom'} - ${lastMessage.detail || 'details'}</span>
                </div>
                <div class="detail-row">
                    <span class="label">Message Content:</span>
                    <span class="value">${lastMessage.detail || JSON.stringify(lastMessage)}</span>
                </div>
                <div class="detail-row">
                    <span class="label">Sender ID:</span>
                    <span class="value">${lastMessage.sender || vehicle.id}</span>
                </div>
                <div class="detail-row">
                    <span class="label">Recipients:</span>
                    <span class="value">${Array.isArray(lastMessage.recipients) ? lastMessage.recipients.join(', ') : lastMessage.recipients}</span>
                </div>
                <div class="detail-row">
                    <span class="label">Message Role:</span>
                    <span class="value">${lastMessage.role || 'sender'}</span>
                </div>
                ` : ''}
                ${vehicle.dsrc_trusted && lastMessage ? `
                <div class="detail-row">
                    <span class="label">Message Timestamp:</span>
                    <span class="value">${lastMessage.timestamp || 'N/A'}</span>
                </div>
                ` : ''}
                <div class="communication-section">
                    <h5>📡 Communication Metrics</h5>
                    <div class="detail-row">
                        <span class="label">Bandwidth:</span>
                        <span class="value bandwidth-value">${Math.round(bandwidth)} Mbps</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">Throughput:</span>
                        <span class="value throughput-value">${Math.round(throughput)} Mbps</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">Latency:</span>
                        <span class="value latency-value">${Math.round(latency)} ms</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">Signal Strength:</span>
                        <span class="value signal-value">${Math.round(signalStrength)} dBm</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">Communication Mode:</span>
                        <span class="value comm-mode">${vehicle.communication_mode || 'V2X'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">Network Slice:</span>
                        <span class="value slice-type">${vehicle.slice_type || 'eMBB'}</span>
                    </div>
                </div>
                <div id="lte-status-widget">
                    <div class="detail-row">
                        <span class="label">LTE Status:</span>
                        <span class="value">Loading...</span>
                    </div>
                </div>
            </div>
        `;
        this.updateLteStatus(vehicle.id);
    }

    async updateLteStatus(vehicleId) {
        const widget = document.getElementById('lte-status-widget');
        if (!widget) return;

        try {
            const response = await fetch(`/lte/status/${vehicleId}`);
            if (!response.ok) throw new Error('Failed to fetch LTE status');
            const status = await response.json();

            widget.innerHTML = `
                <div class="communication-section lte-section">
                    <h5>📶 LTE Link Status</h5>
                    <div class="detail-row">
                        <span class="label">Connection:</span>
                        <span class="value">${status.connected ? 'Online' : 'Offline'}</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">RSRP:</span>
                        <span class="value">${status.rsrp} dBm</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">SINR:</span>
                        <span class="value">${status.sinr} dB</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">Throughput:</span>
                        <span class="value">${status.throughput} Mbps</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">Bandwidth:</span>
                        <span class="value">${status.bandwidth} MHz</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">Latency:</span>
                        <span class="value">${status.latency} ms</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">Mode:</span>
                        <span class="value">${status.mode}</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">Carrier:</span>
                        <span class="value">${status.carrier}</span>
                    </div>
                    <div class="detail-row">
                        <span class="label">Updated:</span>
                        <span class="value">${status.last_updated}</span>
                    </div>
                </div>
            `;
        } catch (error) {
            console.error('LTE status error:', error);
            widget.innerHTML = `
                <div class="communication-section lte-section">
                    <h5>📶 LTE Link Status</h5>
                    <div class="detail-row">
                        <span class="label">Status:</span>
                        <span class="value">Unavailable</span>
                    </div>
                </div>
            `;
        }
    }
    
    updateTrafficLightsDisplay() {
        for (const [direction, color] of Object.entries(this.trafficLights)) {
            const element = document.getElementById(`${direction}-light`);
            if (element) {
                element.textContent = color.charAt(0).toUpperCase() + color.slice(1);
                element.setAttribute('data-color', color);
                
                if (this.emergencyActive && color === 'green') {
                    element.style.boxShadow = '0 0 10px #ff0000';
                    element.style.animation = 'pulse 1s infinite';
                } else {
                    element.style.boxShadow = 'none';
                    element.style.animation = 'none';
                }
            }
        }
    }
    
    updateEventsDisplay() {
        const eventsList = document.getElementById('events-list');
        
        if (this.events.length === 0) {
            eventsList.innerHTML = '<p class="no-events">No events yet. Start the simulation to see events.</p>';
            return;
        }
        
        eventsList.innerHTML = this.events.map(event => {
            const payloadMarkup = event.payload ? `<div><strong>Payload:</strong> ${JSON.stringify(event.payload)}</div>` : '';
            const senderMarkup = event.sender ? `<div><strong>Sender:</strong> ${event.sender}</div>` : '';
            const recipientsMarkup = event.recipients ? `<div><strong>Recipients:</strong> ${Array.isArray(event.recipients) ? event.recipients.join(', ') : event.recipients}</div>` : '';
            const metaBlock = payloadMarkup || senderMarkup || recipientsMarkup
                ? `<div class="event-payload">${payloadMarkup}${senderMarkup}${recipientsMarkup}</div>`
                : '';
            
            return `
            <div class="event-item event-${event.type}">
                <div class="event-time">${event.timestamp}</div>
                <div class="event-type">${event.type.toUpperCase()}</div>
                <div class="event-message">${event.message}</div>
                ${metaBlock}
            </div>
        `;
        }).join('');
        
        eventsList.scrollTop = eventsList.scrollHeight;
    }
}

// Initialize simulation when page loads
document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = `
        @keyframes pulse {
            0% { opacity: 1; }
            50% { opacity: 0.7; }
            100% { opacity: 1; }
        }
        
        .event-emergency, .event-ambulance_added, .event-priority_given {
            border-left: 4px solid #e74c3c;
            background: #fadbd8;
        }
        
        .event-vehicles_added {
            border-left: 4px solid #3498db;
            background: #d6eaf8;
        }
        
        .event-dsrc_v2v {
            border-left: 4px solid #1abc9c;
            background: #e8f8f5;
        }
        
        .status-emergency {
            color: #e74c3c;
            font-weight: bold;
        }
        
        .status-stopped {
            color: #c0392b;
            font-weight: bold;
        }
        
        .communication-section {
            margin-top: 15px;
            padding-top: 15px;
            border-top: 2px solid #3498db;
            background: rgba(52, 152, 219, 0.1);
            border-radius: 8px;
            padding: 15px;
        }
        
        .communication-section h5 {
            color: #2c3e50;
            margin-top: 0;
            margin-bottom: 12px;
            font-size: 1.1em;
            text-align: center;
            border-bottom: 1px solid #3498db;
            padding-bottom: 8px;
        }
        
        .trusted-yes {
            color: #27ae60;
            font-weight: bold;
            background: rgba(39, 174, 96, 0.1);
            border-radius: 6px;
            padding: 4px 8px;
        }
        
        .trusted-no {
            color: #c0392b;
            font-weight: bold;
            background: rgba(192, 57, 43, 0.1);
            border-radius: 6px;
            padding: 4px 8px;
        }
        
        .lte-section {
            margin-top: 15px;
            padding-top: 15px;
            border-top: 2px solid #1abc9c;
            background: rgba(26, 188, 156, 0.1);
            border-radius: 8px;
        }
        
        .bandwidth-value {
            color: #27ae60;
            font-weight: bold;
        }
        
        .throughput-value {
            color: #2980b9;
            font-weight: bold;
        }
        
        .latency-value {
            color: #e67e22;
            font-weight: bold;
        }
        
        .signal-value {
            color: #9b59b6;
            font-weight: bold;
        }
        
        .comm-mode, .slice-type {
            color: #34495e;
            font-weight: bold;
        }
    `;
    document.head.appendChild(style);
    
    window.simulation = new Simulation();
    document.getElementById('stop-btn').disabled = true;
});

// Handle page cleanup
window.addEventListener('beforeunload', function() {
    if (window.simulation && window.simulation.isRunning) {
        window.simulation.stopSimulation();
    }
});