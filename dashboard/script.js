import * as THREE from "three";

import { RoomEnvironment } from
    "three/addons/environments/RoomEnvironment.js";

import { RoundedBoxGeometry } from
    "three/addons/geometries/RoundedBoxGeometry.js";


// ==========================================
// 1. CREATE THE 3D ENVIRONMENT
// ==========================================

const viewer = document.getElementById("viewer");

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
    45, 1, 0.1, 100
);

camera.position.set(4.3, 3.1, 6.4);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true
});

renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
);

renderer.setClearColor(0x000000, 0);

renderer.outputColorSpace = THREE.SRGBColorSpace;

renderer.toneMapping = THREE.ACESFilmicToneMapping;

renderer.toneMappingExposure = 1;

viewer.appendChild(renderer.domElement);


// Resize the 3D viewer automatically

function resizeViewer() {

    const width = viewer.clientWidth;
    const height = viewer.clientHeight;

    if (!width || !height) return;

    camera.aspect = width / height;

    camera.updateProjectionMatrix();

    renderer.setSize(width, height, false);

    renderer.render(scene, camera);
}


// ==========================================
// 2. REALISTIC LIGHTING AND REFLECTIONS
// ==========================================

const pmrem = new THREE.PMREMGenerator(renderer);

const room = new RoomEnvironment();

const reflection = pmrem.fromScene(room, 0.04);

scene.environment = reflection.texture;

room.dispose();
pmrem.dispose();


// Main light

const keyLight = new THREE.DirectionalLight(
    0xffffff, 2.0
);

keyLight.position.set(-3, 5, 5);

scene.add(keyLight);


// Secondary light

const fillLight = new THREE.DirectionalLight(
    0xd9e6ff, 0.7
);

fillLight.position.set(4, 1, 2);

scene.add(fillLight);


// Edge lighting

const rimLight = new THREE.DirectionalLight(
    0xffffff, 1.3
);

rimLight.position.set(2, 4, -5);

scene.add(rimLight);


// ==========================================
// 3. CREATE THE ROYAL BLUE CUBE
// ==========================================

const geometry = new RoundedBoxGeometry(
    2, 2, 2, 4, 0.055
);

const material = new THREE.MeshPhysicalMaterial({

    color: 0x4169e1,

    metalness: 0.2,

    roughness: 0.23,

    clearcoat: 1,

    clearcoatRoughness: 0.12,

    envMapIntensity: 0.85

});

const cube = new THREE.Mesh(
    geometry,
    material
);

scene.add(cube);


// Reference axes

const axes = new THREE.AxesHelper(2.8);

axes.setColors(
    new THREE.Color(0xff6978),
    new THREE.Color(0x42d9b0),
    new THREE.Color(0x81a5ff)
);

scene.add(axes);

resizeViewer();

new ResizeObserver(resizeViewer).observe(viewer);


// ==========================================
// 4. CREATE THE REAL-TIME GRAPH
// ==========================================

const chart = new Chart(
    document.getElementById("motionChart"), {

    type: "line",

    data: {

        datasets: [

            {
                label: "Roll",
                data: [],
                borderColor: "#81a5ff",
                borderWidth: 2,
                pointRadius: 0,
                tension: 0.2
            },

            {
                label: "Pitch",
                data: [],
                borderColor: "#42d9b0",
                borderWidth: 2,
                pointRadius: 0,
                tension: 0.2
            }

        ]
    },

    options: {

        responsive: true,

        maintainAspectRatio: false,

        animation: false,

        plugins: {

            legend: {

                labels: {

                    color: "#dbe2ef",

                    usePointStyle: true,

                    boxWidth: 8,

                    font: {
                        family: "Manrope, Segoe UI, sans-serif"
                    }

                }
            }
        },

        scales: {

            y: {

                title: {
                    display: true,
                    text: "Angle (degrees)",
                    color: "#a3adbf"
                },

                ticks: {
                    color: "#a3adbf"
                },

                grid: {
                    color: "rgba(145, 161, 190, 0.12)"
                }

            },

            x: {

                type: "linear",

                min: 0,

                max: 10,

                title: {
                    display: true,
                    text: "Time (seconds)",
                    color: "#a3adbf"
                },

                ticks: {
                    color: "#a3adbf",
                    maxTicksLimit: 7
                },

                grid: {
                    color: "rgba(145, 161, 190, 0.08)"
                }

            }
        }
    }
});


// Update graph

let lastUpdate = -Infinity;

let chartStart = performance.now();


function clearChart() {

    chart.data.datasets.forEach(dataset => {
        dataset.data = [];
    });

    chart.options.scales.x.min = 0;
    chart.options.scales.x.max = 10;

    chartStart = performance.now();

    lastUpdate = -Infinity;

    chart.update("none");
}


function updateChart(time, roll, pitch) {

    if (time - lastUpdate < 100) return;

    lastUpdate = time;

    const seconds = Math.max(
        0, (time - chartStart) / 1000
    );

    const left = Math.max(0, seconds - 10);

    const values = [roll, pitch];

    chart.data.datasets.forEach((dataset, index) => {

        dataset.data.push({
            x: seconds,
            y: values[index]
        });

        while (
            dataset.data.length &&
            dataset.data[0].x < left
        ) {
            dataset.data.shift();
        }

    });

    chart.options.scales.x.min = left;

    chart.options.scales.x.max =
        Math.max(10, seconds);

    chart.update("none");
}


// ==========================================
// 5. PAUSE AND RESUME
// ==========================================

let paused = false;

let pauseStarted = 0;

let totalPaused = 0;

const pauseBtn = document.getElementById("pauseBtn");

pauseBtn.onclick = function () {

    paused = !paused;

    const now = performance.now();

    if (paused) {

        pauseStarted = now;

    } else {

        totalPaused += now - pauseStarted;

        if (liveMode) {

            clearChart();

        } else {

            chartStart += now - pauseStarted;

        }
    }

    this.querySelector(".button-label").textContent =
        paused ? "Resume" : "Pause";

    this.querySelector(".button-icon").textContent =
        paused ? "▶" : "Ⅱ";

    this.setAttribute(
        "aria-pressed",
        String(paused)
    );
};


// ==========================================
// 6. ESP32 WEBSOCKET COMMUNICATION
// ==========================================

let socket = null;

let liveMode = false;

let liveRoll = 0;

let livePitch = 0;

let lastSensorTime = 0;

let connectionTimer;

const status = document.getElementById("status");

const dataSource = document.getElementById("dataSource");

const connectBtn = document.getElementById("connectBtn");

const espIP = document.getElementById("espIP");


// Update connection status

function setStatus(message, state) {

    status.textContent = message;

    status.dataset.state = state;

}


// Update connect button appearance

function setConnectButton(connected) {

    connectBtn.querySelector(".button-label").textContent =
        connected ? "Disconnect" : "Connect";

    connectBtn.querySelector(".button-icon").textContent =
        connected ? "×" : "↗";

    espIP.disabled = connected;
}


// Establish WebSocket connection

document.getElementById("connectionForm").onsubmit =
function (event) {

    event.preventDefault();

    if (socket) {

        socket.close();

        return;
    }

    const ip = espIP.value.trim();

    const parts = ip.split(".");

    if (
        parts.length !== 4 ||
        parts.some(part =>
            !/^\d{1,3}$/.test(part) ||
            Number(part) > 255
        )
    ) {

        setStatus(
            "Enter a valid IPv4 address",
            "error"
        );

        espIP.focus();

        return;
    }

    const normalizedIP = parts.map(Number).join(".");

    let failed = false;

    try {

        socket = new WebSocket(
            `ws://${normalizedIP}:81`
        );

    } catch (error) {

        setStatus(
            "Unable to start connection",
            "error"
        );

        return;
    }

    setStatus(
        "Connecting to ESP32…",
        "connecting"
    );

    setConnectButton(true);

    const currentSocket = socket;

    connectionTimer = setTimeout(() => {

        if (
            socket === currentSocket &&
            currentSocket.readyState === WebSocket.CONNECTING
        ) {

            failed = true;

            currentSocket.close();
        }

    }, 10000);


    socket.onopen = function () {

        clearTimeout(connectionTimer);

        setStatus(
            "Connected — awaiting sensor data",
            "connecting"
        );
    };


    socket.onmessage = function (event) {

        try {

            const data = JSON.parse(event.data);

            if (
                !Number.isFinite(data.roll) ||
                !Number.isFinite(data.pitch)
            ) return;

            liveRoll = data.roll;

            livePitch = data.pitch;

            lastSensorTime = performance.now();

            if (!liveMode) clearChart();

            liveMode = true;

            dataSource.textContent =
                "Live MPU6050 readings";

            setStatus(
                "ESP32 connected — live mode",
                "live"
            );

        } catch (error) {

            console.warn(
                "Invalid sensor data",
                error
            );

        }
    };


    socket.onerror = function () {

        failed = true;

    };


    socket.onclose = function () {

        clearTimeout(connectionTimer);

        socket = null;

        if (liveMode) clearChart();

        liveMode = false;

        dataSource.textContent =
            "Simulated readings";

        setConnectButton(false);

        setStatus(

            failed
                ? "Connection failed — simulation mode"
                : "Simulation mode — ESP32 disconnected",

            failed ? "error" : "simulation"
        );
    };
};


// ==========================================
// 7. ANIMATION AND SENSOR UPDATES
// ==========================================

function animate(time) {

    requestAnimationFrame(animate);

    const stale =
        liveMode &&
        performance.now() - lastSensorTime > 2000;

    if (stale) {

        setStatus(
            "Connected — sensor data paused",
            "connecting"
        );

        dataSource.textContent =
            "Last received readings";
    }

    if (paused) return;

    const simTime = time - totalPaused;

    const roll = liveMode
        ? liveRoll
        : Math.sin(simTime / 1000) * 45;

    const pitch = liveMode
        ? livePitch
        : Math.cos(simTime / 1500) * 30;


    // Rotate the cube

    cube.rotation.z =
        THREE.MathUtils.degToRad(roll);

    cube.rotation.x =
        THREE.MathUtils.degToRad(pitch);


    // Update angle readings

    document.getElementById("roll").textContent =
        roll.toFixed(2);

    document.getElementById("pitch").textContent =
        pitch.toFixed(2);


    // Update graph

    if (!stale) {

        updateChart(time, roll, pitch);

    }


    // Render the 3D scene

    renderer.render(scene, camera);
}


// Start animation

requestAnimationFrame(animate);