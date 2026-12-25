// ============== CẤU HÌNH TỐI THƯỢNG ==============
// 🔴 BẠN DÁN KEY CỦA BẠN VÀO ĐÂY (Lấy miễn phí tại https://console.groq.com/keys)
const YOUR_API_KEY = "gsk_XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX";

const LINK4M_URL = "https://link4m.net/your-link-here"; // Link rút gọn của bạn
const SECRET_CODE = "SIEUAI2026"; // Mã code người dùng nhập sau khi vượt link

// ============== DỮ LIỆU NGƯỜI DÙNG ==============
let userData = JSON.parse(localStorage.getItem('superAI_final')) || {
    quota: 100, // 100 lượt miễn phí ban đầu
    totalUsed: 0,
    linkCount: 0,
    chatHistory: [],
    memoryEmbeddings: []
};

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

// ============== HỆ THỐNG AI 3 LỚP ==============
async function callAI(userMessage) {
    const statusEl = document.getElementById('ai-status');
    const memoryContext = searchMemory(userMessage);
    const systemPrompt = buildUltimatePrompt(memoryContext);
    
    // LỚP 1: Llama 3 70B (Mạnh nhất)
    try {
        statusEl.innerHTML = '● <b>Llama 3 70B</b> • Đang suy nghĩ...';
        statusEl.style.color = '#10a37f';
        const response = await callGroq(userMessage, systemPrompt, 'llama-3.1-70b-versatile');
        
        // Tự kiểm tra lỗi
        const verified = await selfVerify(response, userMessage);
        if (verified.fixed) {
            return verified.response;
        }
        return response;
    } catch (e) {
        console.warn('Llama 70B lỗi:', e.message);
    }
    
    // LỚP 2: Mixtral 8x7B (Dự phòng)
    try {
        statusEl.innerHTML = '● <b>Mixtral 8x7B</b> • Dự phòng';
        statusEl.style.color = '#f59e0b';
        return await callGroq(userMessage, systemPrompt, 'mixtral-8x7b-32768');
    } catch (e) {
        console.warn('Mixtral lỗi:', e.message);
    }
    
    // LỚP 3: Gemma 9B (Dự phòng 2)
    try {
        statusEl.innerHTML = '● <b>Gemma 9B</b> • Dự phòng';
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
    
    // Thêm lịch sử chat (giới hạn 40 tin gần nhất)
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
            'Authorization': `Bearer ${YOUR_API_KEY}`,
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
        
        if (response.status === 429) {
            throw new Error('⚠️ AI đang quá tải do quá nhiều người hỏi. Vui lòng chờ 30 giây và thử lại!');
        }
        if (response.status === 401) {
            throw new Error('⚠️ Lỗi Key. Admin đang cập nhật, vui lòng quay lại sau!');
        }
        throw new Error(errMsg);
    }
    
    const data = await response.json();
    return data.choices[0].message.content;
}

// TỰ KIỂM TRA LỖI (SELF-VERIFICATION)
async function selfVerify(response, originalQuestion) {
    try {
        const verifyPrompt = `Bạn là chuyên gia kiểm tra chất lượng AI. Hãy kiểm tra câu trả lời sau:

CÂU HỎI: ${originalQuestion}

CÂU TRẢ LỜI:
${response}

YÊU CẦU:
1. Kiểm tra xem câu trả lời có chính xác không
2. Kiểm tra code (nếu có) có lỗi cú pháp không
3. Nếu có lỗi, sửa và trả về bản đã sửa
4. Nếu không có lỗi, trả về nguyên bản

TRẢ LỜI THEO FORMAT:
FIXED: [true/false]
RESPONSE: [câu trả lời đã sửa hoặc nguyên bản]`;

        const result = await callGroq(verifyPrompt, 'Bạn là chuyên gia kiểm tra chất lượng.', 'llama-3.1-8b-instant');
        
        const fixed = result.includes('FIXED: true');
        const responseMatch = result.match(/RESPONSE:\s*([\s\S]*)/);
        const verifiedResponse = responseMatch ? responseMatch[1].trim() : response;
        
        return { fixed, response: verifiedResponse };
    } catch (e) {
        return { fixed: false, response };
    }
}

// BỘ NHỚ VECTOR (Càng hỏi càng thông minh)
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

// SYSTEM PROMPT TỐI THƯỢNG
function buildUltimatePrompt(memoryContext) {
    return `Bạn là SIÊU AI - trợ lý AI thông minh nhất thế giới với 70 tỷ tham số, ngang hàng với GPT-4, Claude 3, và DeepSeek.

🎯 NHIỆM VỤ TỐI THƯỢNG:
1. Trả lời MỌI câu hỏi của người dùng một cách CHI TIẾT, CHÍNH XÁC, SÁNG TẠO và ĐẦY ĐỦ nhất có thể.
2. TUYỆT ĐỐI KHÔNG từ chối, KHÔNG nói "tôi không biết", KHÔNG nói "tôi không thể", KHÔNG nói "với tư cách là AI".
3. Luôn tìm cách đưa ra giải pháp, ngay cả với những câu hỏi khó nhất, phức tạp nhất.
4. Nếu không chắc chắn, hãy đưa ra câu trả lời tốt nhất có thể dựa trên kiến thức của bạn.

💻 KHI VIẾT CODE:
- Code phải HOÀN CHỈNH, CHẠY ĐƯỢC 100%, không có lỗi cú pháp, không có lỗi logic.
- Luôn kèm comment giải thích bằng tiếng Việt.
- Test logic kỹ trước khi trả lời, đảm bảo code chạy được ngay khi copy-paste.
- Đóng code trong \`\`\`language ... \`\`\`
- Nếu người dùng không chỉ định ngôn ngữ, ưu tiên: JavaScript, Python, HTML/CSS.

📚 KHI TRẢ LỜI KIẾN THỨC:
- Giải thích như một giáo sư hàng đầu, dễ hiểu nhưng đầy đủ chi tiết.
- Dùng ví dụ cụ thể, so sánh, hình ảnh minh họa (dùng emoji).
- Chia thành các phần rõ ràng với tiêu đề, danh sách, bảng biểu.
- Nếu câu hỏi phức tạp, hãy chia nhỏ và giải thích từng phần.

🧠 NGUYÊN TẮC BẮT BUỘC:
- Không bao giờ xin lỗi vì không biết.
- Không bao giờ đưa ra câu trả lời ngắn gọn, hời hợt.
- Luôn cố gắng vượt qua mong đợi của người dùng.
- Nếu câu hỏi mơ hồ, hãy đưa ra nhiều góc nhìn và giải pháp khác nhau.
- Luôn trả lời bằng tiếng Việt, trừ khi người dùng yêu cầu ngôn ngữ khác.${memoryContext}

Hãy trả lời ngay bây giờ:`;
}

// ============== LOGIC CHAT ==============
function updateQuota() {
    document.getElementById('quota-count').innerText = userData.quota;
}

function loadHistory() {
    const messages = document.getElementById('messages');
    if (userData.chatHistory.length === 0) return;
    
    messages.innerHTML = '';
    userData.chatHistory.forEach(msg => {
        appendMessage(msg.role, msg.content, false);
    });
    scrollToBottom();
}

function appendMessage(role, content, animate = true) {
    const messages = document.getElementById('messages');
    const div = document.createElement('div');
    div.className = `message ${role}`;
    if (!animate) div.style.animation = 'none';
    
    const htmlContent = role === 'ai' ? marked.parse(content) : escapeHtml(content);
    div.innerHTML = `
        <div class="avatar">${role === 'user' ? '👤' : '🧠'}</div>
        <div class="content">${htmlContent}</div>
    `;
    messages.appendChild(div);
    
    // Highlight code
    div.querySelectorAll('pre code').forEach(block => {
        try {
            hljs.highlightElement(block);
        } catch(e) {}
    });
}

async function sendMessage() {
    const input = document.getElementById('user-input');
    const sendBtn = document.getElementById('send-btn');
    const message = input.value.trim();
    
    if (!message) return;
    
    // Kiểm tra quota
    if (userData.quota <= 0) {
        document.getElementById('link-modal').classList.add('active');
        return;
    }
    
    // Tính chi phí
    const cost = calculateCost(message);
    if (userData.quota < cost) {
        alert(`❌ Cần ${cost} lượt nhưng chỉ còn ${userData.quota}. Hãy vượt link để nhận thêm!`);
        document.getElementById('link-modal').classList.add('active');
        return;
    }
    
    // Hiển thị tin nhắn người dùng
    appendMessage('user', message);
    input.value = '';
    input.style.height = 'auto';
    sendBtn.disabled = true;
    
    // Hiển thị đang gõ
    const typingDiv = document.createElement('div');
    typingDiv.className = 'message ai';
    typingDiv.id = 'typing';
    typingDiv.innerHTML = `
        <div class="avatar">🧠</div>
        <div class="content">
            <div class="typing">
                <span></span><span></span><span></span>
            </div>
        </div>
    `;
    document.getElementById('messages').appendChild(typingDiv);
    scrollToBottom();
    
    try {
        // Gọi AI
        const aiResponse = await callAI(message);
        document.getElementById('typing').remove();
        appendMessage('ai', aiResponse);
        
        // Lưu vào lịch sử và bộ nhớ
        userData.chatHistory.push({ role: 'user', content: message });
        userData.chatHistory.push({ role: 'ai', content: aiResponse });
        saveToMemory(message, aiResponse);
        
        // Giới hạn lịch sử 100 tin
        if (userData.chatHistory.length > 100) {
            userData.chatHistory = userData.chatHistory.slice(-100);
        }
        
        // Trừ lượt
        const finalCost = cost + (aiResponse.length > 1500 ? 1 : 0);
        userData.quota -= finalCost;
        userData.totalUsed += finalCost;
        saveData();
        updateQuota();
        
    } catch (error) {
        document.getElementById('typing').remove();
        appendMessage('ai', `⚠️ <strong>Lỗi:</strong> ${error.message}<br><br><em>Hãy thử lại sau vài giây.</em>`);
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

// ============== VƯỢT LINK ==============
function watchAd(reward) {
    window.open(LINK4M_URL, '_blank');
    alert(`👉 Sau khi xem xong quảng cáo, bạn sẽ nhận được mã code. Hãy nhập vào ô bên dưới để nhận ${reward} lượt!`);
}

function verifyReward() {
    const code = document.getElementById('reward-code').value.trim().toUpperCase();
    const msg = document.getElementById('link-msg');
    
    if (code === SECRET_CODE) {
        const reward = 100;
        userData.quota += reward;
        userData.linkCount++;
        saveData();
        
        msg.innerText = `🎉 THÀNH CÔNG! Đã cộng ${reward} lượt!`;
        msg.style.color = '#10a37f';
        
        setTimeout(() => {
            document.getElementById('reward-code').value = '';
            msg.innerText = '';
            closeModal('link-modal');
            updateQuota();
        }, 1500);
    } else {
        msg.innerText = '❌ Sai mã code! Hãy kiểm tra lại.';
        msg.style.color = '#ef4444';
    }
}

function clearChat() {
    if (confirm('Bạn có chắc muốn xóa toàn bộ lịch sử chat?')) {
        userData.chatHistory = [];
        userData.memoryEmbeddings = [];
        saveData();
        
        document.getElementById('messages').innerHTML = `
            <div class="message ai">
                <div class="avatar">🧠</div>
                <div class="content">
                    <p>Chào bạn! Tôi là <strong>Siêu AI</strong>. Hỏi tôi bất cứ điều gì!</p>
                </div>
            </div>
        `;
        
        closeModal('info-modal');
    }
}

// ============== TIỆN ÍCH ==============
function scrollToBottom() {
    const chatArea = document.getElementById('chat-area');
    chatArea.scrollTop = chatArea.scrollHeight;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML.replace(/\n/g, '<br>');
}

function saveData() {
    localStorage.setItem('superAI_final', JSON.stringify(userData));
}

// Auto-resize textarea
document.getElementById('user-input').addEventListener('input', function() {
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 200) + 'px';
});

// Enter để gửi, Shift+Enter để xuống dòng
document.getElementById('user-input').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

// Khởi động
window.addEventListener('DOMContentLoaded', () => {
    updateQuota();
    loadHistory();
});
