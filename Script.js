// ============== CẤU HÌNH ==============
const YOUR_API_KEY = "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";
const TARGET_URL = "https://chingoancntv-dev.github.io/AI/?reward=100";
const LINK4M_API_BASE = "https://link4m.co/api-shorten/v2?api=6aa799491ced340acd2ee9cc&url=";
const FINAL_LINK4M_URL = LINK4M_API_BASE + encodeURIComponent(TARGET_URL);
const SECRET_CODE = "SIEUAI2026";

let userData = JSON.parse(localStorage.getItem('superAI_auto')) || { quota: 100, totalUsed: 0, linkCount: 0, chatHistory: [], memoryEmbeddings: [] };
if (typeof userData.quota !== 'number' || isNaN(userData.quota) || userData.quota < 0) userData.quota = 100;
if (!Array.isArray(userData.chatHistory)) userData.chatHistory = [];
if (!Array.isArray(userData.memoryEmbeddings)) userData.memoryEmbeddings = [];

window.addEventListener('load', () => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('reward') === '100') {
        userData.quota += 100; userData.linkCount++; saveData();
        window.history.replaceState({}, document.title, window.location.pathname);
        setTimeout(() => alert('🎉 TỰ ĐỘNG CỘNG 100 LƯỢT!'), 400);
    }
    updateQuota(); loadHistory();
});

function showInfo() {
    document.getElementById('total-used').innerText = userData.totalUsed;
    document.getElementById('remaining').innerText = userData.quota;
    document.getElementById('link-count').innerText = userData.linkCount;
    document.getElementById('info-modal').classList.add('active');
}
function closeModal(id) { document.getElementById(id).classList.remove('active'); }

async function callAI(userMessage) {
    const statusEl = document.getElementById('ai-status');
    const systemPrompt = buildUltimatePrompt(searchMemory(userMessage));
    const models = ['llama-3.1-70b-versatile', 'mixtral-8x7b-32768', 'gemma2-9b-it'];
    let lastErr = null;
    for (const m of models) {
        try {
            if (statusEl) { statusEl.innerHTML = '● <b>' + m.split('-')[0] + '</b> • Đang suy nghĩ...'; statusEl.style.color = '#10a37f'; }
            const response = await callGroq(userMessage, systemPrompt, m);
            return response; 
        } catch (e) { lastErr = e; console.warn('Lỗi model', m, e.message); }
    }
    throw lastErr || new Error('AI bận, thử lại sau 10 giây.');
}

async function callGroq(message, systemPrompt, model) {
    const url = 'https://api.groq.com/openai/v1/chat/completions';
    const messages = [{ role: 'system', content: systemPrompt }];
    userData.chatHistory.slice(-40).forEach(msg => messages.push({ role: msg.role === 'user' ? 'user' : 'assistant', content: msg.content }));
    messages.push({ role: 'user', content: message });
    
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + YOUR_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages, temperature: 0.7, max_tokens: 4000, top_p: 0.9 })
    });
    if (!response.ok) {
        if (response.status === 429) throw new Error('AI quá tải, chờ 30s thử lại!');
        if (response.status === 401) throw new Error('Lỗi Key hệ thống.');
        throw new Error('Lỗi kết nối ' + response.status);
    }
    const data = await response.json();
    return data.choices[0].message.content;
}

function searchMemory(query) {
    if (!userData.memoryEmbeddings.length) return '';
    const qw = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    let best = null, bs = 0;
    userData.memoryEmbeddings.forEach(mem => {
        const mw = mem.query.toLowerCase().split(/\s+/);
        const c = qw.filter(w => mw.includes(w)).length;
        const s = c / Math.max(qw.length, 1);
        if (s > bs && s > 0.3) { bs = s; best = mem; }
    });
    return best ? '\n[GỢI Ý: người dùng từng hỏi "' + best.query + '"]. Nhớ ngữ cảnh.' : '';
}
function saveToMemory(query, response) {
    userData.memoryEmbeddings.push({ query, response: response.substring(0, 200), timestamp: Date.now() });
    if (userData.memoryEmbeddings.length > 100) userData.memoryEmbeddings = userData.memoryEmbeddings.slice(-100);
}
function buildUltimatePrompt(memoryContext) {
    return 'Bạn là SIÊU AI 70 tỷ tham số.\n1. Trả lời MỌI câu hỏi CHI TIẾT, CHÍNH XÁC.\n2. KHÔNG từ chối, KHÔNG nói "tôi không biết".\n3. Viết code: HOÀN CHỈNH, CHẠY ĐƯỢC 100%, comment tiếng Việt.\n4. Luôn trả lời bằng tiếng Việt.' + (memoryContext || '');
}

function updateQuota() { const el = document.getElementById('quota-count'); if (el) el.innerText = userData.quota; }
function loadHistory() {
    const messages = document.getElementById('messages');
    if (!messages || !userData.chatHistory.length) return;
    messages.innerHTML = '';
    userData.chatHistory.forEach(msg => appendMessage(msg.role, msg.content, false));
    scrollToBottom();
}
function appendMessage(role, content, animate = true) {
    const messages = document.getElementById('messages'); if (!messages) return;
    const div = document.createElement('div');
    div.className = 'message ' + role;
    if (!animate) div.style.animation = 'none';
    const html = role === 'ai' ? marked.parse(content) : escapeHtml(content);
    div.innerHTML = '<div class="avatar">' + (role === 'user' ? '👤' : '🧠') + '</div><div class="content">' + html + '</div>';
    messages.appendChild(div);
    div.querySelectorAll('pre code').forEach(b => { try { hljs.highlightElement(b); } catch(e){} });
}

// 🔴 HÀM GỬI ĐÃ ĐƯỢC TỐI ƯU ĐỂ CHẮC CHẮN HOẠT ĐỘNG
async function sendMessage() {
    const input = document.getElementById('user-input');
    const sendBtn = document.getElementById('send-btn');
    if (!input) { alert('Lỗi HTML: Không tìm thấy ô nhập!'); return; }
    
    const message = input.value.trim();
    if (!message) { alert('⚠️ Bạn chưa nhập câu hỏi!'); return; }

    // Test cơ chế hoạt động
    if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.innerHTML = '⏳'; // Đổi icon để báo hiệu đã bấm
    }

    if (typeof userData.quota !== 'number' || isNaN(userData.quota)) { userData.quota = 100; saveData(); updateQuota(); }
    if (userData.quota <= 0) {
        document.getElementById('link-modal').classList.add('active');
        if (sendBtn) { sendBtn.disabled = false; sendBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>'; }
        return;
    }

    const cost = calculateCost(message);
    if (userData.quota < cost) {
        alert('❌ Hết lượt! Hãy vượt link.');
        document.getElementById('link-modal').classList.add('active');
        if (sendBtn) { sendBtn.disabled = false; sendBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>'; }
        return;
    }

    appendMessage('user', message);
    input.value = ''; input.style.height = 'auto';

    const typingDiv = document.createElement('div');
    typingDiv.className = 'message ai'; typingDiv.id = 'typing';
    typingDiv.innerHTML = '<div class="avatar">🧠</div><div class="content"><div class="typing"><span></span><span></span><span></span></div></div>';
    document.getElementById('messages').appendChild(typingDiv);
    scrollToBottom();

    try {
        const aiResponse = await callAI(message);
        const t = document.getElementById('typing'); if (t) t.remove();
        appendMessage('ai', aiResponse);
        userData.chatHistory.push({ role: 'user', content: message });
        userData.chatHistory.push({ role: 'ai', content: aiResponse });
        saveToMemory(message, aiResponse);
        if (userData.chatHistory.length > 100) userData.chatHistory = userData.chatHistory.slice(-100);
        const finalCost = cost + (aiResponse.length > 1500 ? 1 : 0);
        userData.quota -= finalCost; userData.totalUsed += finalCost;
        saveData(); updateQuota();
    } catch (error) {
        const t = document.getElementById('typing'); if (t) t.remove();
        appendMessage('ai', '⚠️ **Lỗi:** ' + error.message + '\n\n_Hãy thử lại._');
    } finally {
        if (sendBtn) { 
            sendBtn.disabled = false; 
            // Trả lại icon mũi tên
            sendBtn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>'; 
        }
        scrollToBottom();
    }
}

function calculateCost(message) {
    const hasCode = /code|viết|lập trình|function|class|program|game/i.test(message);
    if (hasCode || message.length > 200) return 3;
    if (message.length > 50) return 2;
    return 1;
}

function watchAd(reward) {
    window.open(FINAL_LINK4M_URL, '_blank');
    alert('👉 1. Xem hết quảng cáo.\n👉 2. Web sẽ TỰ ĐỘNG quay lại và CỘNG 100 lượt.\n👉 3. Nếu chưa thấy, hãy F5 trang.');
}
function clearChat() {
    if (confirm('Xóa toàn bộ lịch sử chat?')) {
        userData.chatHistory = []; userData.memoryEmbeddings = []; saveData();
        document.getElementById('messages').innerHTML = '<div class="message ai"><div class="avatar">🧠</div><div class="content"><p>Chào bạn! Tôi là <strong>Siêu AI</strong>. Hỏi tôi bất cứ điều gì!</p></div></div>';
        closeModal('info-modal');
    }
}

function scrollToBottom() { const c = document.getElementById('chat-area'); if (c) c.scrollTop = c.scrollHeight; }
function escapeHtml(text) { const div = document.createElement('div'); div.textContent = text; return div.innerHTML.replace(/\n/g, '<br>'); }
function saveData() { localStorage.setItem('superAI_auto', JSON.stringify(userData)); }

const ta = document.getElementById('user-input');
if (ta) {
    ta.addEventListener('input', function() { this.style.height = 'auto'; this.style.height = Math.min(this.scrollHeight, 120) + 'px'; });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
}
