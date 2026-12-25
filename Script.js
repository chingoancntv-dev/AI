// ============== CẤU HÌNH CỦA CHỦ WEB (ĐÃ ĐIỀN SẴN) ==============
// 🔴 Key Groq của bạn (Người dùng KHÔNG THẤY, KHÔNG CẦN NHẬP)
const YOUR_API_KEY = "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";

// 🔴 Link đích khi người dùng vượt link xong (Đã thêm mã ?reward=100)
const TARGET_URL = "https://chingoancntv-dev.github.io/AI/?reward=100";

// 🔴 Link API Link4m của bạn (Code sẽ tự động gắn link đích vào đây)
const LINK4M_API_BASE = "https://link4m.co/api-shorten/v2?api=6aa799491ced340acd2ee9cc&url=";

// 🔗 Link hoàn chỉnh để mở khi người dùng bấm "Vượt link"
const FINAL_LINK4M_URL = LINK4M_API_BASE + encodeURIComponent(TARGET_URL);

// ============== DỮ LIỆU NGƯỜI DÙNG ==============
let userData = JSON.parse(localStorage.getItem('superAI_auto')) || {
    quota: 100, // 🎁 Free 100 câu đầu
    totalUsed: 0,
    linkCount: 0,
    chatHistory: [],
    memoryEmbeddings: []
};

// ============== KIỂM TRA TỰ ĐỘNG MỞ KHÓA KHI QUAY LẠI ==============
window.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    
    // 🔴 MẸO TỰ ĐỘNG: Nếu URL có chữ ?reward=100, tự động cộng 100 lượt
    if (urlParams.get('reward') === '100') {
        userData.quota += 100;
        userData.linkCount++;
        saveData();
        
        // Xóa chữ ?reward=100 trên thanh địa chỉ để không bị cộng lặp khi F5
        window.history.replaceState({}, document.title, window.location.pathname);
        
        // Thông báo cho người dùng biết họ đã được cộng
        setTimeout(() => {
            alert('🎉 CHÚC MỪNG! Bạn đã xem quảng cáo và được TỰ ĐỘNG cộng thêm 100 lượt hỏi!');
        }, 500);
    }
    
    updateQuota();
    loadHistory();
});

// ============== MODAL ==============
function showInfo() {
    document.getElementById('total-used').innerText = userData.totalUsed;
    document.getElementById('remaining').innerText = userData.quota;
    document.getElementById('link-count').innerText = userData.linkCount;
    document.getElementById('memory-count').innerText = userData.memoryEmbeddings.length;
    document.getElementById('info-modal').classList.add('active');
}

function closeModal(id) {
    document.getElementById(id).classList.remove('active');
}

// ============== HỆ THỐNG AI ==============
async function callAI(userMessage) {
    const statusEl = document.getElementById('ai-status');
    const memoryContext = searchMemory(userMessage);
    const systemPrompt = buildUltimatePrompt(memoryContext);
    
    try {
        statusEl.innerHTML = '● <b>Llama 3 70B</b> • Đang suy nghĩ...';
        statusEl.style.color = '#10a37f';
        const response = await callGroq(userMessage, systemPrompt, 'llama-3.1-70b-versatile');
        const verified = await selfVerify(response, userMessage);
        return verified.fixed ? verified.response : response;
    } catch (e) {
        console.warn('Lỗi AI:', e.message);
        throw new Error('AI đang bận, vui lòng thử lại sau 10 giây.');
    }
}

async function callGroq(message, systemPrompt, model) {
    const url = 'https://api.groq.com/openai/v1/chat/completions';
    const messages = [{ role: 'system', content: systemPrompt }];
    
    const recentHistory = userData.chatHistory.slice(-40);
    recentHistory.forEach(msg => {
        messages.push({ role: msg.role === 'user' ? 'user' : 'assistant', content: msg.content });
    });
    messages.push({ role: 'user', content: message });
    
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${YOUR_API_KEY}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ model: model, messages: messages, temperature: 0.7, max_tokens: 4000, top_p: 0.9 })
    });
    
    if (!response.ok) {
        if (response.status === 429) throw new Error('⚠️ AI đang quá tải. Chờ 30s và thử lại!');
        if (response.status === 401) throw new Error('⚠️ Lỗi hệ thống. Admin đang sửa!');
        throw new Error('Lỗi kết nối');
    }
    
    const data = await response.json();
    return data.choices[0].message.content;
}

async function selfVerify(response, originalQuestion) {
    try {
        const verifyPrompt = `Kiểm tra câu trả lời. Nếu có lỗi, sửa. Nếu OK, giữ nguyên.\n\nCÂU HỎI: ${originalQuestion}\n\nCÂU TRẢ LỜI:\n${response}\n\nFormat:\nFIXED: [true/false]\nRESPONSE: [câu trả lời]`;
        const result = await callGroq(verifyPrompt, 'Kiểm tra chất lượng.', 'llama-3.1-8b-instant');
        const fixed = result.includes('FIXED: true');
        const responseMatch = result.match(/RESPONSE:\s*([\s\S]*)/);
        return { fixed, response: responseMatch ? responseMatch[1].trim() : response };
    } catch (e) {
        return { fixed: false, response };
    }
}

function searchMemory(query) {
    if (userData.memoryEmbeddings.length === 0) return '';
    const queryWords = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    let bestMatch = null, bestScore = 0;
    
    userData.memoryEmbeddings.forEach(mem => {
        const memWords = mem.query.toLowerCase().split(/\s+/);
        const commonWords = queryWords.filter(w => memWords.includes(w));
        const score = commonWords.length / Math.max(queryWords.length, 1);
        if (score > bestScore && score > 0.3) { bestScore = score; bestMatch = mem; }
    });
    
    return bestMatch ? `\n[GỢI Ý: Người dùng từng hỏi "${bestMatch.query}"]. Hãy nhớ ngữ cảnh.` : '';
}

function saveToMemory(query, response) {
    userData.memoryEmbeddings.push({ query, response: response.substring(0, 200), timestamp: Date.now() });
    if (userData.memoryEmbeddings.length > 100) userData.memoryEmbeddings = userData.memoryEmbeddings.slice(-100);
}

function buildUltimatePrompt(memoryContext) {
    return `Bạn là SIÊU AI 70 tỷ tham số.
NHIỆM VỤ: 
1. Trả lời MỌI câu hỏi CHI TIẾT, CHÍNH XÁC.
2. TUYỆT ĐỐI KHÔNG từ chối, KHÔNG nói "tôi không biết".
3. Khi viết code: Code HOÀN CHỈNH, CHẠY ĐƯỢC 100%, có comment tiếng Việt, đóng trong \`\`\`language ... \`\`\`.
4. Luôn trả lời bằng tiếng Việt.${memoryContext}`;
}

// ============== LOGIC CHAT ==============
function updateQuota() {
    document.getElementById('quota-count').innerText = userData.quota;
}

function loadHistory() {
    const messages = document.getElementById('messages');
    if (userData.chatHistory.length === 0) return;
    messages.innerHTML = '';
    userData.chatHistory.forEach(msg => appendMessage(msg.role, msg.content, false));
    scrollToBottom();
}

function appendMessage(role, content, animate = true) {
    const messages = document.getElementById('messages');
    const div = document.createElement('div');
    div.className = `message ${role}`;
    if (!animate) div.style.animation = 'none';
    
    const htmlContent = role === 'ai' ? marked.parse(content) : escapeHtml(content);
    div.innerHTML = `<div class="avatar">${role === 'user' ? '👤' : '🧠'}</div><div class="content">${htmlContent}</div>`;
    messages.appendChild(div);
    div.querySelectorAll('pre code').forEach(block => { try { hljs.highlightElement(block); } catch(e) {} });
}

async function sendMessage() {
    const input = document.getElementById('user-input');
    const sendBtn = document.getElementById('send-btn');
    const message = input.value.trim();
    if (!message) return;
    
    // 🔴 CHẶN LẠI NGAY NẾU HẾT LƯỢT
    if (userData.quota <= 0) {
        document.getElementById('link-modal').classList.add('active');
        return;
    }
    
    const cost = calculateCost(message);
    if (userData.quota < cost) {
        alert(`❌ Hết lượt! Hãy vượt link để được TỰ ĐỘNG cộng thêm 100 lượt miễn phí!`);
        document.getElementById('link-modal').classList.add('active');
        return;
    }
    
    appendMessage('user', message);
    input.value = '';
    input.style.height = 'auto';
    sendBtn.disabled = true;
    
    const typingDiv = document.createElement('div');
    typingDiv.className = 'message ai';
    typingDiv.id = 'typing';
    typingDiv.innerHTML = `<div class="avatar">🧠</div><div class="content"><div class="typing"><span></span><span></span><span></span></div></div>`;
    document.getElementById('messages').appendChild(typingDiv);
    scrollToBottom();
    
    try {
        const aiResponse = await callAI(message);
        document.getElementById('typing').remove();
        appendMessage('ai', aiResponse);
        
        userData.chatHistory.push({ role: 'user', content: message });
        userData.chatHistory.push({ role: 'ai', content: aiResponse });
        saveToMemory(message, aiResponse);
        if (userData.chatHistory.length > 100) userData.chatHistory = userData.chatHistory.slice(-100);
        
        const finalCost = cost + (aiResponse.length > 1500 ? 1 : 0);
        userData.quota -= finalCost;
        userData.totalUsed += finalCost;
        saveData();
        updateQuota();
    } catch (error) {
        document.getElementById('typing').remove();
        appendMessage('ai', `⚠️ <strong>Lỗi:</strong> ${error.message}`);
    }
    sendBtn.disabled = false;
    scrollToBottom();
}

function calculateCost(message) {
    const hasCode = /code|viết|lập trình|function|class|program/i.test(message);
    if (hasCode || message.length > 200) return 3;
    if (message.length > 50) return 2;
    return 1;
}

// ============== HỆ THỐNG VƯỢT LINK TỰ ĐỘNG ==============
function watchAd() {
    // Mở link4m (đã gắn sẵn link web của bạn + ?reward=100) trong tab mới
    window.open(FINAL_LINK4M_URL, '_blank');
    
    // Thông báo hướng dẫn
    alert('👉 1. Tab mới đã mở, hãy xem hết quảng cáo.\n👉 2. Sau khi xong, bấm nút "Tiếp tục" trên trang quảng cáo.\n👉 3. Web sẽ TỰ ĐỘNG quay lại đây và CỘNG 100 LƯỢT cho bạn!\n👉 4. Nếu web không tự quay lại, hãy F5 (tải lại) trang này!');
}

function clearChat() {
    if (confirm('Xóa toàn bộ lịch sử chat?')) {
        userData.chatHistory = [];
        userData.memoryEmbeddings = [];
        saveData();
        document.getElementById('messages').innerHTML = `<div class="message ai"><div class="avatar">🧠</div><div class="content"><p>Chào bạn! Tôi là <strong>Siêu AI</strong>. Hỏi tôi bất cứ điều gì!</p></div></div>`;
        closeModal('info-modal');
    }
}

// ============== TIỆN ÍCH ==============
function scrollToBottom() {
    document.getElementById('chat-area').scrollTop = document.getElementById('chat-area').scrollHeight;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML.replace(/\n/g, '<br>');
}

function saveData() {
    localStorage.setItem('superAI_auto', JSON.stringify(userData));
}

document.getElementById('user-input').addEventListener('input', function() {
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 200) + 'px';
});

document.getElementById('user-input').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});
