// STARKERS TELEMETRY DASHBOARD

console.log("STARKERS Dashboard Loaded!");

// DEMO TELEMETRY DATA
const demoData = {
    currentSpeed: 65,
    topSpeed: 92,
    lateralG: 1.2,
    longitudinalG: 0.8,
    lapTime: "01:24",
    lapNumber: 3,
    bestLap: "01:22",
    previousLap: "01:25"
};

// UPDATE DASHBOARD VALUES
function updateDashboard(data) {
    document.getElementById("current-speed").textContent = data.currentSpeed;
    document.getElementById("top-speed").textContent = data.topSpeed;
    document.getElementById("lateral-g").textContent = data.lateralG;
    document.getElementById("longitudinal-g").textContent = data.longitudinalG;
    document.getElementById("lap-time").textContent = data.lapTime;
    document.getElementById("lap-number").textContent = data.lapNumber;
    document.getElementById("best-lap").textContent = data.bestLap;
    document.getElementById("previous-lap").textContent = data.previousLap;
}

updateDashboard(demoData);

// STATUS
document.getElementById("kart-status").textContent = "Demo Mode";
document.getElementById("network-status").textContent = "Not Connected";

// SPEED ANALYSIS GRAPH
new Chart(document.getElementById("speed-chart"), {
    type: "line",
    data: {
        labels: ["0s", "5s", "10s", "15s", "20s", "25s", "30s"],
        datasets: [{
            label: "Speed (km/h)",
            data: [20, 35, 48, 65, 72, 85, 65],
            borderColor: "#a855f7",
            backgroundColor: "rgba(168, 85, 247, 0.15)",
            fill: true,
            tension: 0.4
        }]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                labels: { color: "#ffffff" }
            }
        },
        scales: {
            x: {
                ticks: { color: "#aaaaaa" }
            },
            y: {
                beginAtZero: true,
                ticks: { color: "#aaaaaa" },
                title: {
                    display: true,
                    text: "Speed (km/h)",
                    color: "#ffffff"
                }
            }
        }
    }
});

// G-FORCE ANALYSIS GRAPH
new Chart(document.getElementById("gforce-chart"), {
    type: "line",
    data: {
        labels: ["0s", "5s", "10s", "15s", "20s", "25s", "30s"],
        datasets: [
            {
                label: "Lateral G",
                data: [0.2, 0.5, 1.1, 1.3, 0.8, 1.2, 0.6],
                borderColor: "#a855f7",
                tension: 0.4
            },
            {
                label: "Longitudinal G",
                data: [0.1, 0.4, 0.7, 0.5, 0.9, 0.6, 0.3],
                borderColor: "#38bdf8",
                tension: 0.4
            }
        ]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                labels: { color: "#ffffff" }
            }
        },
        scales: {
            x: {
                ticks: { color: "#aaaaaa" }
            },
            y: {
                ticks: { color: "#aaaaaa" },
                title: {
                    display: true,
                    text: "G-Force",
                    color: "#ffffff"
                }
            }
        }
    }
});

console.log("Performance graphs loaded!");
// GPS MAP INITIALIZATION

const demoLocation = [19.0760, 72.8777];

const map = L.map("map").setView(demoLocation, 15);

// Map design
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
}).addTo(map);

// Kart marker
const kartMarker = L.marker(demoLocation).addTo(map);

kartMarker.bindPopup("STARKERS KART - DEMO LOCATION");
// DEMO GPS MOVEMENT

const demoRoute = [
    [19.0760, 72.8777],
    [19.0765, 72.8782],
    [19.0770, 72.8787],
    [19.0775, 72.8792],
    [19.0780, 72.8797]
];

let gpsIndex = 0;

setInterval(() => {

    gpsIndex = (gpsIndex + 1) % demoRoute.length;

    const newPosition = demoRoute[gpsIndex];

    kartMarker.setLatLng(newPosition);

    map.panTo(newPosition);

}, 1000);

console.log("GPS Map Loaded Successfully!");
// DISPLAY EXCEL DATA INSIDE DASHBOARD


const excelButton = document.getElementById("excel-button");
const excelPreview = document.getElementById("excel-preview");

excelButton.addEventListener("click", async () => {

    if (!excelPreview.hidden) {
        excelPreview.hidden = true;
        excelButton.textContent = "VIEW EXCEL DATA";
        return;
    }

    try {
        const response = await fetch("telemetry.xlsx");

        if (!response.ok) {
            throw new Error("Excel file not found");
        }

        const buffer = await response.arrayBuffer();

        const workbook = XLSX.read(buffer, {
            type: "array"
        });

        const sheet = workbook.Sheets[workbook.SheetNames[0]];

        excelPreview.innerHTML = XLSX.utils.sheet_to_html(sheet);

        excelPreview.hidden = false;
        excelButton.textContent = "CLOSE EXCEL DATA";

    } catch (error) {
        console.error("Excel loading error:", error);
        alert("Unable to load Excel file. Check telemetry.xlsx.");
    }

});
