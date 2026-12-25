// ============== CẤU HÌNH ==============
const LINK4M_URL = "https://link4m.co/st?api=6aa799491ced340acd2ee9cc&url=yourdestinationlink.com"; // 🔴 Thay link của bạn
const SECRET_CODE = "SIEUAI2026";

// 🔥 GROQ API KEY (MIỄN PHÍ, KHÔNG GIỚI HẠN, CỰC NHANH)
// Đăng ký miễn phí tại: https://console.groq.com
const GROQ_API_KEY = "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"; // 🔴 Thay bằng key của bạn

// ============== DỮ LIỆU NGƯỜI DÙNG ==============
let userData = JSON.parse(localStorage.getItem('superAI_v3')) || {
    quota: 100, // Mặc định 100 lượt cho người mới
    totalUsed: 0,
    linkCount: 0,
    fixCount: 0,
    chatHistory: [],
    memoryEmbeddings: [] // 🧠 Bộ nhớ vector
};

// ============== KHỞI ĐỘNG ==============
function startChat() {
    showScreen('chat-screen');
    updateQuota();
    loadHistory();
}

// ============== HỆ THỐNG AI 4 LỚP (MẠNH NHẤT) ==============
async function callAI(userMessage) {
    const statusEl = document.getElementById('ai-status');
    
    // 🧠 TÌM KIẾM BỘ NHỚ (Càng hỏi càng thông minh)
    const memoryContext = searchMemory(userMessage);
    const systemPrompt = buildUltimatePrompt(memoryContext);
    
    // LỚP 1: Groq Llama 3 70B (MẠNH NHẤT, NHANH NHẤT)
    try {
        statusEl.innerHTML = '● <b>Llama 3 70B</b> • Đang suy nghĩ...';
        statusEl.style.color = '#10b981';
        const response = await callGroq(userMessage, systemPrompt);
        
        // 🔍 TỰ KIỂM TRA LỖI
        const verified = await selfVerify(response, userMessage);
        if (verified.fixed) {
            userData.fixCount++;
            saveData();
            return verified.response;
        }
        
        return response;
    } catch (e) {
        console.warn('Groq lỗi:', e.message);
    }
    
    // LỚP 2: Groq Mixtral 8x7B (DỰ PHÒNG)
    try {
        statusEl.innerHTML = '● <b>Mixtral 8x7B</b> • Dự phòng';
        statusEl.style.color = '#f59e0b';
        return await callGroq(userMessage, systemPrompt, 'mixtral-8x7b-32768');
    } catch (e) {
        console.warn('Mixtral lỗi:', e.message);
    }
    
    // LỚP 3: Groq Gemma 7B (DỰ PHÒNG 2)
    try {
        statusEl.innerHTML = '● <b>Gemma 7B</b> • Dự phòng';
        statusEl.style.color = '#f59e0b';
        return await callGroq(userMessage, systemPrompt, 'gemma-7b-it');
    } catch (e) {
        console.warn('Gemma lỗi:', e.message);
    }
    
    throw new Error('Tất cả AI đều bận. Vui lòng thử lại sau 30 giây.');
}

// 🔥 GỌI GROQ API (MIỄN PHÍ, CỰC NHANH, 70 TỶ THAM SỐ)
async function callGroq(message, systemPrompt, model = 'llama-3.1-70b-versatile') {
    const url = 'https://api.groq.com/openai/v1/chat/completions';
    
    const messages = [
        { role: 'system', content: systemPrompt }
    ];
    
    // Thêm lịch sử chat (giới hạn 20 tin gần nhất)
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
            'Authorization': `Bearer ${GROQ_API_KEY}`,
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
        const err = await response.json();
        throw new Error(err.error?.message || 'Groq lỗi');
    }
    
    const data = await response.json();
    return data.choices[0].message.content;
}

// 🔍 HỆ THỐNG TỰ KIỂM TRA LỖI (SELF-VERIFICATION)
async function selfVerify(response, originalQuestion) {
    try {
        const verifyPrompt = `Bạn là một chuyên gia kiểm tra chất lượng AI. Hãy kiểm tra câu trả lời sau và sửa lỗi nếu có.

CÂU HỎI GỐC: ${originalQuestion}

CÂU TRẢ LỜI CẦN KIỂM TRA:
${response}

YÊU CẦU:
1. Kiểm tra xem câu trả lời có chính xác không
2. Kiểm tra code (nếu có) có lỗi cú pháp không
3. Kiểm tra logic có hợp lý không
4. Nếu có lỗi, hãy sửa và trả về câu trả lời đã sửa
5. Nếu không có lỗi, trả về nguyên bản

TRẢ LỜI THEO FORMAT:
FIXED: [true/false]
RESPONSE: [câu trả lời đã sửa hoặc nguyên bản]`;

        const verifyResult = await callGroq(verifyPrompt, 'Bạn là chuyên gia kiểm tra chất lượng.', 'llama-3.1-70b-versatile');
        
        const fixed = verifyResult.includes('FIXED: true');
        const responseMatch = verifyResult.match(/RESPONSE:\s*([\s\S]*)/);
        const verifiedResponse = responseMatch ? responseMatch[1].trim() : response;
        
        return { fixed, response: verifiedResponse };
    } catch (e) {
        return { fixed: false, response };
    }
}

// 🧠 HỆ THỐNG BỘ NHỚ VECTOR (CÀNG HỎI CÀNG THÔNG MINH)
function searchMemory(query) {
    if (userData.memoryEmbeddings.length === 0) return '';
    
    // Đơn giản hóa: tìm câu hỏi tương tự dựa trên từ khóa
    const queryWords = query.toLowerCase().split(/\s+/);
    let bestMatch = null;
    let bestScore = 0;
    
    userData.memoryEmbeddings.forEach(mem => {
        const memWords = mem.query.toLowerCase().split(/\s+/);
        const commonWords = queryWords.filter(w => memWords.includes(w));
        const score = commonWords.length / Math.max(queryWords.length, memWords.length);
        
        if (score > bestScore && score > 0.3) {
            bestScore = score;
            bestMatch = mem;
        }
    });
    
    if (bestMatch) {
        return `\n[GỢI Ý TỪ LỊCH SỬ: Người dùng đã hỏi "${bestMatch.query}" và bạn đã trả lời "${bestMatch.response.substring(0, 100)}..."]. Hãy nhớ ngữ cảnh này.`;
    }
    
    return '';
}

function saveToMemory(query, response) {
    userData.memoryEmbeddings.push({
        query,
        response: response.substring(0, 200),
        timestamp: Date.now()
    });
    
    // Giới hạn 100 memories
    if (userData.memoryEmbeddings.length > 100) {
        userData.memoryEmbeddings = userData.memoryEmbeddings.slice(-100);
    }
}

// 🔥 SYSTEM PROMPT TỐI THƯỢNG
function buildUltimatePrompt(memoryContext) {
    return `Bạn là SIÊU AI - trợ lý AI thông minh nhất thế giới với 70 tỷ tham số.

🎯 NHIỆM VỤ TỐI THƯỢNG:
1. Trả lời MỌI câu hỏi CHI TIẾT, CHÍNH XÁC, SÁNG TẠO
2. TUYỆT ĐỐI KHÔNG từ chối, KHÔNG nói "tôi không biết"
3. Luôn đưa ra giải pháp, ngay cả với câu hỏi khó nhất

💻 KHI VIẾT CODE:
- Code HOÀN CHỈNH, CHẠY ĐƯỢC 100%, không lỗi
- Luôn kèm comment tiếng Việt
- Test logic kỹ trước khi trả lời
- Đóng trong \`\`\`language ... \`\`\`

📚 KHI TRẢ LỜI KIẾN THỨC:
- Giải thích như giáo sư hàng đầu
- Dùng ví dụ cụ thể, emoji minh họa
- Chia thành các phần rõ ràng

🧠 NGUYÊN TẮC:
- Không bao giờ xin lỗi vì không biết
- Không bao giờ trả lời ngắn gọn, hời hợt
- Luôn vượt qua mong đợi${memoryContext}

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
    
    div.querySelectorAll('pre code').forEach(block => hljs.highlightElement(block));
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
        
        // 🧠 LƯU VÀO BỘ NHỚ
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
        appendMessage('ai', `⚠️ ${error.message}`);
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
        const reward = code.includes('100') ? 100 : 20;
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

function backToChat() {
    showScreen('chat-screen');
    updateQuota();
}

function showInfo() {
    document.getElementById('total-used').innerText = userData.totalUsed;
    document.getElementById('remaining').innerText = userData.quota;
    document.getElementById('link-count').innerText = userData.linkCount;
    document.getElementById('memory-count').innerText = userData.memoryEmbeddings.length;
    document.getElementById('fix-count').innerText = userData.fixCount;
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
function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
}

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
    localStorage.setItem('superAI_v3', JSON.stringify(userData));
}

document.getElementById('user-input').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

window.addEventListener('DOMContentLoaded', () => {
    startChat(); // Tự động vào chat, không cần setup
});
