// ============== CẤU HÌNH ==============
const LINK4M_URL = "https://link4m.co/st?api=6aa799491ced340acd2ee9cc&url=yourdestinationlink.com"; // 🔴 Thay link của bạn
const SECRET_CODE = "SIEUAI2026";

// ============== DỮ LIỆU NGƯỜI DÙNG ==============
let userData = JSON.parse(localStorage.getItem('superAI_v4')) || {
    apiKey: '',
    quota: 100,
    totalUsed: 0,
    linkCount: 0,
    chatHistory: [],
    memoryEmbeddings: []
};

// ============== ĐIỀU HƯỚNG MÀN HÌNH ==============
function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const screen = document.getElementById(id);
    if (screen) screen.classList.add('active');
}

function goToKeySetup() {
    showScreen('key-screen');
}

function backToWelcome() {
    showScreen('welcome-screen');
}

function backToChat() {
    showScreen('chat-screen');
    updateQuota();
}

// ============== XỬ LÝ API KEY ==============
function saveKey() {
    const keyInput = document.getElementById('api-key-input');
    const msg = document.getElementById('key-msg');
    const key = keyInput.value.trim();
    
    // Kiểm tra key hợp lệ
    if (!key) {
        msg.innerText = '❌ Vui lòng dán API Key!';
        msg.style.color = '#ef4444';
        return;
    }
    
    if (!key.startsWith('gsk_')) {
        msg.innerText = '❌ Key không hợp lệ! Phải bắt đầu bằng "gsk_"';
        msg.style.color = '#ef4444';
        return;
    }
    
    if (key.length < 20) {
        msg.innerText = '❌ Key quá ngắn, có vẻ chưa đúng!';
        msg.style.color = '#ef4444';
        return;
    }
    
    // Lưu key
    userData.apiKey = key;
    saveData();
    
    msg.innerText = '✅ Lưu thành công! Đang chuyển vào chat...';
    msg.style.color = '#10b981';
    
    // Chuyển sang màn hình chat sau 1 giây
    setTimeout(() => {
        startChat();
    }, 1000);
}

function resetKey() {
    if (confirm('Bạn có chắc muốn đổi API Key? Lịch sử chat sẽ được giữ nguyên.')) {
        userData.apiKey = '';
        saveData();
        showScreen('welcome-screen');
    }
}

// ============== BẮT ĐẦU CHAT ==============
function startChat() {
    // Kiểm tra API key
    if (!userData.apiKey || !userData.apiKey.startsWith('gsk_')) {
        alert('⚠️ Bạn cần nhập API Key trước!');
        showScreen('key-screen');
        return;
    }
    
    try {
        showScreen('chat-screen');
        updateQuota();
        loadHistory();
    } catch (error) {
        console.error('Lỗi khi khởi động chat:', error);
        alert('❌ Có lỗi xảy ra: ' + error.message);
    }
}

// ============== HỆ THỐNG AI 3 LỚP DỰ PHÒNG ==============
async function callAI(userMessage) {
    const statusEl = document.getElementById('ai-status');
    const memoryContext = searchMemory(userMessage);
    const systemPrompt = buildUltimatePrompt(memoryContext);
    
    // LỚP 1: Groq Llama 3 70B
    try {
        statusEl.innerHTML = '● <b>Llama 3 70B</b> • Đang suy nghĩ...';
        statusEl.style.color = '#10b981';
        const response = await callGroq(userMessage, systemPrompt, 'llama-3.1-70b-versatile');
        
        // Tự kiểm tra lỗi
        const verified = await selfVerify(response, userMessage);
        return verified.fixed ? verified.response : response;
    } catch (e) {
        console.warn('Llama 70B lỗi:', e.message);
    }
    
    // LỚP 2: Groq Mixtral
    try {
        statusEl.innerHTML = '● <b>Mixtral 8x7B</b> • Dự phòng';
        statusEl.style.color = '#f59e0b';
        return await callGroq(userMessage, systemPrompt, 'mixtral-8x7b-32768');
    } catch (e) {
        console.warn('Mixtral lỗi:', e.message);
    }
    
    // LỚP 3: Groq Gemma
    try {
        statusEl.innerHTML = '● <b>Gemma 7B</b> • Dự phòng';
        statusEl.style.color = '#f59e0b';
        return await callGroq(userMessage, systemPrompt, 'gemma2-9b-it');
    } catch (e) {
        console.warn('Gemma lỗi:', e.message);
    }
    
    throw new Error('Tất cả AI đều bận. Vui lòng thử lại sau 30 giây.');
}

// GỌI GROQ API
async function callGroq(message, systemPrompt, model) {
    const url = 'https://api.groq.com/openai/v1/chat/completions';
    
    const messages = [{ role: 'system', content: systemPrompt }];
    
    const recentHistory = userData.chatHistory.slice(-40);
    recentHistory.forEach(msg => {
        messages.push({
            role: msg.role === 'user' ? 'user' : 'assistant',
            content: msg.content
        });
    });
    
    messages.push({ role: 'user', content: message });
    
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${userData.apiKey}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            model: model,
            messages: messages,
            temperature: 0.7,
            max_tokens: 4000,
            top_p: 0.9
        })
    });
    
    if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        const errMsg = err.error?.message || `Lỗi ${response.status}`;
        
        if (response.status === 401) {
            throw new Error('API Key không hợp lệ. Vui lòng kiểm tra lại trong Cài đặt.');
        }
        throw new Error(errMsg);
    }
    
    const data = await response.json();
    return data.choices[0].message.content;
}

// TỰ KIỂM TRA LỖI
async function selfVerify(response, originalQuestion) {
    try {
        const verifyPrompt = `Kiểm tra câu trả lời sau. Nếu có lỗi, sửa và trả về bản đã sửa. Nếu OK, trả về nguyên bản.

CÂU HỎI: ${originalQuestion}

CÂU TRẢ LỜI:
${response}

Trả lời theo format:
FIXED: [true/false]
RESPONSE: [câu trả lời]`;

        const result = await callGroq(verifyPrompt, 'Bạn là chuyên gia kiểm tra chất lượng.', 'llama-3.1-8b-instant');
        
        const fixed = result.includes('FIXED: true');
        const responseMatch = result.match(/RESPONSE:\s*([\s\S]*)/);
        const verifiedResponse = responseMatch ? responseMatch[1].trim() : response;
        
        return { fixed, response: verifiedResponse };
    } catch (e) {
        return { fixed: false, response };
    }
}

// BỘ NHỚ VECTOR
function searchMemory(query) {
    if (userData.memoryEmbeddings.length === 0) return '';
    
    const queryWords = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    let bestMatch = null;
    let bestScore = 0;
    
    userData.memoryEmbeddings.forEach(mem => {
        const memWords = mem.query.toLowerCase().split(/\s+/);
        const commonWords = queryWords.filter(w => memWords.includes(w));
        const score = commonWords.length / Math.max(queryWords.length, 1);
        
        if (score > bestScore && score > 0.3) {
            bestScore = score;
            bestMatch = mem;
        }
    });
    
    if (bestMatch) {
        return `\n[GỢI Ý TỪ LỊCH SỬ: Người dùng đã hỏi "${bestMatch.query}" và nhận câu trả lời về "${bestMatch.response.substring(0, 100)}..."]. Hãy nhớ ngữ cảnh này.`;
    }
    
    return '';
}

function saveToMemory(query, response) {
    userData.memoryEmbeddings.push({
        query,
        response: response.substring(0, 200),
        timestamp: Date.now()
    });
    
    if (userData.memoryEmbeddings.length > 100) {
        userData.memoryEmbeddings = userData.memoryEmbeddings.slice(-100);
    }
}

// SYSTEM PROMPT
function buildUltimatePrompt(memoryContext) {
    return `Bạn là SIÊU AI - trợ lý AI thông minh nhất thế giới với 70 tỷ tham số.

🎯 NHIỆM VỤ:
1. Trả lời MỌI câu hỏi CHI TIẾT, CHÍNH XÁC, SÁNG TẠO
2. KHÔNG từ chối, KHÔNG nói "tôi không biết"
3. Luôn đưa ra giải pháp

💻 KHI VIẾT CODE:
- Code HOÀN CHỈNH, CHẠY ĐƯỢC 100%
- Kèm comment tiếng Việt
- Đóng trong \`\`\`language ... \`\`\`

📚 KHI TRẢ LỜI KIẾN THỨC:
- Giải thích như giáo sư
- Dùng ví dụ cụ thể, emoji
- Chia thành các phần rõ ràng

🧠 NGUYÊN TẮC:
- Không xin lỗi vì không biết
- Không trả lời ngắn gọn
- Luôn vượt mong đợi${memoryContext}

Trả lời bằng tiếng Việt.`;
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
    
    div.querySelectorAll('pre code').forEach(block => {
        try { hljs.highlightElement(block); } catch(e) {}
    });
}

async function sendMessage() {
    const input = document.getElementById('user-input');
    const sendBtn = document.getElementById('send-btn');
    const message = input.value.trim();
    
    if (!message) return;
    
    if (userData.quota <= 0) {
        showScreen('link-screen');
        return;
    }
    
    const cost = calculateCost(message);
    if (userData.quota < cost) {
        alert(`❌ Cần ${cost} lượt nhưng chỉ còn ${userData.quota}. Hãy vượt link!`);
        showScreen('link-screen');
        return;
    }
    
    appendMessage('user', message);
    input.value = '';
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
        
        if (userData.chatHistory.length > 100) {
            userData.chatHistory = userData.chatHistory.slice(-100);
        }
        
        const finalCost = cost + (aiResponse.length > 1500 ? 1 : 0);
        userData.quota -= finalCost;
        userData.totalUsed += finalCost;
        saveData();
        updateQuota();
        
    } catch (error) {
        document.getElementById('typing').remove();
        appendMessage('ai', `⚠️ <b>Lỗi:</b> ${error.message}<br><br><i>Hãy thử lại hoặc kiểm tra API Key trong phần ℹ️</i>`);
    }
    
    sendBtn.disabled = false;
    scrollToBottom();
}

function calculateCost(message) {
    const hasCode = /code|viết|lập trình|function|class/i.test(message);
    if (hasCode || message.length > 200) return 3;
    if (message.length > 50) return 2;
    return 1;
}

// ============== VƯỢT LINK ==============
function watchAd(reward) {
    window.open(LINK4M_URL, '_blank');
    alert(`👉 Xem xong → Nhập mã code để nhận ${reward} lượt!`);
}

function verifyReward() {
    const code = document.getElementById('reward-code').value.trim().toUpperCase();
    const msg = document.getElementById('link-msg');
    
    if (code === SECRET_CODE) {
        const reward = 100;
        userData.quota += reward;
        userData.linkCount++;
        saveData();
        msg.innerText = `🎉 THÀNH CÔNG! +${reward} lượt`;
        msg.style.color = '#10b981';
        setTimeout(() => {
            document.getElementById('reward-code').value = '';
            msg.innerText = '';
            backToChat();
        }, 1500);
    } else {
        msg.innerText = '❌ Sai mã!';
        msg.style.color = '#ef4444';
    }
}

function showInfo() {
    document.getElementById('total-used').innerText = userData.totalUsed;
    document.getElementById('remaining').innerText = userData.quota;
    document.getElementById('link-count').innerText = userData.linkCount;
    document.getElementById('memory-count').innerText = userData.memoryEmbeddings.length;
    showScreen('info-screen');
}

function clearChat() {
    if (confirm('Xóa toàn bộ lịch sử?')) {
        userData.chatHistory = [];
        userData.memoryEmbeddings = [];
        saveData();
        document.getElementById('messages').innerHTML = `
            <div class="message ai">
                <div class="avatar">🧠</div>
                <div class="content">Chào bạn! Tôi là <b>Siêu AI</b>. Hỏi tôi bất cứ điều gì!</div>
            </div>`;
    }
}

// ============== TIỆN ÍCH ==============
function scrollToBottom() {
    const c = document.getElementById('chat-container');
    c.scrollTop = c.scrollHeight;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML.replace(/\n/g, '<br>');
}

function saveData() {
    localStorage.setItem('superAI_v4', JSON.stringify(userData));
}

// ============== KHỞI ĐỘNG ==============
document.getElementById('user-input').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

window.addEventListener('DOMContentLoaded', () => {
    // Nếu đã có API key thì vào thẳng chat, không thì hiện màn hình chào
    if (userData.apiKey && userData.apiKey.startsWith('gsk_')) {
        startChat();
    } else {
        showScreen('welcome-screen');
    }
});
