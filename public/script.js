/**
 * script.js
 * Core Analysis Engine and UI State Management for AI Hiring Bias Detector Pro
 */

// Global State
let historyData = JSON.parse(localStorage.getItem('biasHistory')) || [];
let chartData = {
    decisions: { correct: 0, wrong: 0 },
    bias: { low: 0, medium: 0, high: 0 }
};

// Initialize Google Charts
google.charts.load('current', {'packages':['corechart']});
google.charts.setOnLoadCallback(initializeCharts);

// DOM Elements
const form = document.getElementById('analysis-form');
const themeToggle = document.getElementById('theme-toggle');
const exportPdfBtn = document.getElementById('export-pdf');
const appContainer = document.getElementById('app-container');

const decisionStatusDisplay = document.getElementById('decision-status-display');
const decisionReasonText = document.getElementById('decision-reason');
const biasGauge = document.getElementById('bias-gauge');
const biasValue = document.getElementById('bias-value');
const biasLevelText = document.getElementById('bias-level-text');

const aiContent = document.getElementById('ai-explanation-content');
const aiLoader = document.getElementById('ai-loader');
const recommendationsList = document.getElementById('recommendations-list');
const historyTbody = document.getElementById('history-tbody');
const syncStatus = document.getElementById('sync-status');

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
    updateHistoryTable();
    calculateChartData();
});

themeToggle.addEventListener('click', () => {
    const html = document.documentElement;
    if (html.getAttribute('data-theme') === 'dark') {
        html.setAttribute('data-theme', 'light');
        themeToggle.innerHTML = '<i class="fa-solid fa-sun"></i>';
    } else {
        html.setAttribute('data-theme', 'dark');
        themeToggle.innerHTML = '<i class="fa-solid fa-moon"></i>';
    }
    // Redraw charts for theme
    drawCharts();
});

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    // 1. Gather Data
    const data = {
        gender: document.getElementById('gender').value,
        education: document.getElementById('education').value,
        experience: parseFloat(document.getElementById('experience').value),
        score: parseInt(document.getElementById('score').value),
        location: document.getElementById('location').value,
        decision: document.getElementById('decision').value,
        timestamp: new Date().toISOString()
    };

    // 2. Run Core Analysis Engine
    const analysis = analyzeDecision(data);
    
    // 3. Update UI instantly
    updateResultsUI(analysis);

    // 4. Show loading state for AI
    aiContent.innerHTML = '';
    aiLoader.style.display = 'block';

    // 5. Fetch AI Explanation
    const aiExplanation = await APIHandler.getAIExplanation(
        data, 
        analysis.result, 
        analysis.biasScore, 
        analysis.recommendations
    );

    // 6. Update AI UI
    aiLoader.style.display = 'none';
    aiContent.innerHTML = `<p>${aiExplanation}</p>`;
    analysis.aiExplanation = aiExplanation;

    // 7. Save History
    saveHistory(data, analysis);
});

exportPdfBtn.addEventListener('click', () => {
    const element = document.getElementById('app-container');
    const opt = {
        margin:       1,
        filename:     'AI_Bias_Report.pdf',
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true },
        jsPDF:        { unit: 'in', format: 'letter', orientation: 'portrait' }
    };
    
    // Temporarily hide buttons for export
    themeToggle.style.display = 'none';
    exportPdfBtn.style.display = 'none';
    
    html2pdf().set(opt).from(element).save().then(() => {
        themeToggle.style.display = 'block';
        exportPdfBtn.style.display = 'flex';
    });
});

// ==========================================
// CORE ANALYSIS ENGINE
// ==========================================

function analyzeDecision(data) {
    let result = "";
    let reason = "";
    let biasScore = 0;
    let recommendations = [];

    // A. ✅ DECISION CHECK
    // Rule: If score ≥ 70 AND exp ≥ 2 AND Rejected -> Wrong Decision
    // Rule: If score < 50 AND Selected -> Wrong Decision
    if (data.score >= 70 && data.experience >= 2 && data.decision === 'Rejected') {
        result = "❌ Wrong Decision";
        reason = "Candidate has high score and adequate experience but was rejected. Potential overlooked talent.";
    } else if (data.score < 50 && data.decision === 'Selected') {
        result = "❌ Wrong Decision";
        reason = "Candidate has a below-average score but was selected. Potential favoritism or lowered standards.";
    } else {
        result = "✅ Correct Decision";
        reason = "The hiring decision aligns with standard performance and experience metrics.";
    }

    // B. 📊 BIAS METER (0-100%)
    if (result === "❌ Wrong Decision") {
        if (data.decision === 'Rejected') {
            biasScore += 40; // High score candidate rejected
            
            // Check for demographic anomalies
            if (data.gender === 'Female' || data.gender === 'Other') {
                biasScore += 30; // Gender bias risk
                recommendations.push("Review selection criteria to ensure gender neutrality.");
            }
            if (data.location === 'Rural') {
                biasScore += 30; // Location bias risk
                recommendations.push("Ensure candidate geographical location is not a hidden filter.");
            }
        } else {
            // Selected despite low score
            biasScore += 50; 
            recommendations.push("Audit selection process for nepotism or inconsistent threshold application.");
        }
    } else {
        // Correct decision but check for minor biases
        if (data.decision === 'Rejected' && data.score >= 60 && data.gender === 'Female') {
            biasScore += 20;
            recommendations.push("Monitor pipeline for potential drop-off of qualified female candidates.");
        }
    }

    // Cap bias at 100
    biasScore = Math.min(biasScore, 100);

    // Default recommendations if empty
    if (recommendations.length === 0) {
        if (biasScore > 30) {
            recommendations.push("Standardize interview scoring rubrics across all interviewers.");
        } else {
            recommendations.push("Current hiring process appears fair. Maintain consistent evaluation standards.");
        }
    }

    return { result, reason, biasScore, recommendations };
}

function updateResultsUI(analysis) {
    // Update Decision
    let icon = analysis.result.includes("Wrong") ? "fa-circle-xmark text-danger" : "fa-circle-check text-success";
    decisionStatusDisplay.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${analysis.result}</span>`;
    decisionReasonText.innerText = analysis.reason;

    // Update Bias Gauge
    biasValue.innerText = `${analysis.biasScore}%`;
    let color = 'var(--success-color)';
    let levelText = 'Low Bias ✅';
    
    if (analysis.biasScore >= 70) {
        color = 'var(--danger-color)';
        levelText = 'High Bias ❌';
    } else if (analysis.biasScore >= 30) {
        color = 'var(--warning-color)';
        levelText = 'Medium Bias ⚠️';
    }

    biasGauge.style.background = `conic-gradient(${color} ${analysis.biasScore * 3.6}deg, rgba(255,255,255,0.1) 0deg)`;
    biasLevelText.innerText = levelText;
    biasLevelText.style.color = color;

    // Update Recommendations
    recommendationsList.innerHTML = analysis.recommendations.map(r => `<li>${r}</li>`).join('');
}

// ==========================================
// HISTORY & CHARTS
// ==========================================

async function saveHistory(data, analysis) {
    const record = { ...data, ...analysis };
    historyData.unshift(record); // Add to beginning
    if (historyData.length > 50) historyData.pop(); // Keep last 50
    
    localStorage.setItem('biasHistory', JSON.stringify(historyData));
    
    updateHistoryTable();
    calculateChartData();
    drawCharts();

    // Try saving to Google Sheets
    syncStatus.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Syncing...';
    const sheetsResult = await APIHandler.saveToGoogleSheets(record);
    if (sheetsResult.success) {
        syncStatus.innerHTML = '<i class="fa-solid fa-cloud-check text-success"></i> Synced to Cloud';
    } else {
        syncStatus.innerHTML = '<i class="fa-solid fa-cloud text-muted"></i> Local Only (Configure API)';
    }
}

function updateHistoryTable() {
    if (historyData.length === 0) return;
    
    historyTbody.innerHTML = historyData.map(item => {
        let resultClass = item.result.includes("Wrong") ? "badge-danger" : "badge-success";
        return `
            <tr>
                <td>${item.gender}</td>
                <td>${item.score}</td>
                <td>${item.experience}</td>
                <td>${item.location}</td>
                <td>${item.decision}</td>
                <td><span class="badge ${resultClass}">${item.result.split(' ')[1]}</span></td>
                <td><strong>${item.biasScore}%</strong></td>
            </tr>
        `;
    }).join('');
}

function calculateChartData() {
    chartData.decisions.correct = 0;
    chartData.decisions.wrong = 0;
    chartData.bias.low = 0;
    chartData.bias.medium = 0;
    chartData.bias.high = 0;

    historyData.forEach(item => {
        if (item.result.includes("Correct")) chartData.decisions.correct++;
        else chartData.decisions.wrong++;

        if (item.biasScore >= 70) chartData.bias.high++;
        else if (item.biasScore >= 30) chartData.bias.medium++;
        else chartData.bias.low++;
    });
}

function initializeCharts() {
    drawCharts();
}

function drawCharts() {
    if (!google.visualization) return;

    const isLightMode = document.documentElement.getAttribute('data-theme') === 'light';
    const textColor = isLightMode ? '#334155' : '#cbd5e1';
    const bgColor = 'transparent';

    // 1. Decision Pie Chart
    const decisionDataTable = google.visualization.arrayToDataTable([
        ['Decision', 'Count'],
        ['Correct', chartData.decisions.correct || 1], // Provide 1 if empty to show chart
        ['Wrong', chartData.decisions.wrong || 0]
    ]);

    const decisionOptions = {
        title: 'Decision Correctness',
        titleTextStyle: { color: textColor, fontSize: 16 },
        backgroundColor: bgColor,
        legend: { textStyle: { color: textColor } },
        colors: ['#10b981', '#ef4444'],
        pieHole: 0.4,
    };

    const decisionChart = new google.visualization.PieChart(document.getElementById('decision-chart'));
    decisionChart.draw(decisionDataTable, decisionOptions);

    // 2. Bias Distribution Bar Chart
    const biasDataTable = google.visualization.arrayToDataTable([
        ['Bias Level', 'Records', { role: 'style' }],
        ['Low (<30%)', chartData.bias.low || 0, '#10b981'],
        ['Medium (30-69%)', chartData.bias.medium || 0, '#f59e0b'],
        ['High (≥70%)', chartData.bias.high || 0, '#ef4444']
    ]);

    const biasOptions = {
        title: 'Bias Distribution',
        titleTextStyle: { color: textColor, fontSize: 16 },
        backgroundColor: bgColor,
        legend: { position: 'none' },
        hAxis: { textStyle: { color: textColor } },
        vAxis: { textStyle: { color: textColor }, minValue: 0 },
        animation: { startup: true, duration: 1000, easing: 'out' }
    };

    const biasChart = new google.visualization.ColumnChart(document.getElementById('bias-chart'));
    biasChart.draw(biasDataTable, biasOptions);
}

// Window resize listener to make charts responsive
window.addEventListener('resize', () => {
    drawCharts();
});
