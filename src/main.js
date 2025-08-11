import axios from "axios";

const TOKEN = "8243068897:AAHAeAk7Q9bQvGhxB8kkjDTssj9Lo1FbcBE";
const BOT_URL = `https://api.telegram.org/bot${TOKEN}`;
const ADMIN_CHAT_ID = "6797825387"; // Admin chat ID

// Ma'lumotlar saqlash
const users = new Map();
const questions = new Map();
let lastUpdateId = 0;

// Bot ishga tushirish
async function startBot() {
    console.log("Bot ishga tushdi...");
    while (true) {
        try {
            await processUpdates();
            await sleep(1000);
        } catch (error) {
            console.error("Xato:", error);
            await sleep(5000);
        }
    }
}

// Yangilanishlarni qayta ishlash
async function processUpdates() {
    const response = await axios.get(
        `${BOT_URL}/getUpdates?offset=${lastUpdateId + 1}&timeout=30`
    );
    const updates = response.data.result;

    for (const update of updates) {
        lastUpdateId = update.update_id;
        if (update.message) await handleMessage(update.message);
        else if (update.callback_query)
            await handleCallbackQuery(update.callback_query);
    }
}

async function handleMessage(message) {
    const chatId = message.chat.id;
    const text = message.text;
    const userId = message.from.id;

    console.log(`Xabar keldi: ${text} - dan ${userId}`);

    // Admin ekan tekshirish
    if (chatId.toString() === ADMIN_CHAT_ID) {
        await handleAdminMessage(message);
        return;
    }

    // /start komandasi
    if (text === "/start") {
        users.set(userId, { chatId, state: "waiting_question" });

        await sendMessage(chatId, {
            text:
                "Assalomu alaykum!😊 Botimizga xush kelibsiz!\n\n" +
                "Bu bot orqali siz anonim ravishda savol yuborishingiz mumkin.\n" +
                "Savolingizni yozing:",
            reply_markup: {
                keyboard: [
                    [{ text: "❓ Savol berish" }],
                    [{ text: "📋 Yordam" }],
                ],
                resize_keyboard: true,
            },
        });
        return;
    }

    // Yordam komandasi
    if (text === "/help" || text === "📋 Yordam") {
        await sendMessage(chatId, {
            text:
                "🤖 Bot haqida ma'lumot:\n\n" +
                "• Bu bot orqali anonim savol yuborishingiz mumkin\n" +
                "• Savolingizni oddiy matn shaklida yuboring\n" +
                "• Admin javobini tez orada olasiz\n" +
                "• Sizning shaxsingiz sir saqlanadi\n\n" +
                "Savol berish uchun matnni yozing yoki '❓ Savol berish' tugmasini bosing",
        });
        return;
    }

    // Savol berish tugmasi
    if (text === "❓ Savol berish") {
        users.set(userId, { chatId, state: "waiting_question" });
        await sendMessage(chatId, {
            text: "Savolingizni yozing:",
            reply_markup: {
                keyboard: [[{ text: "🔙 Bosh menyu" }]],
                resize_keyboard: true,
            },
        });
        return;
    }

    // Bosh menyu
    if (text === "🔙 Bosh menyu") {
        await sendMessage(chatId, {
            text: "Bosh menyu:",
            reply_markup: {
                keyboard: [
                    [{ text: "❓ Savol berish" }],
                    [{ text: "📋 Yordam" }],
                ],
                resize_keyboard: true,
            },
        });
        return;
    }

    // Foydalanuvchi savol yubormoqda
    const user = users.get(userId);
    if (user && user.state === "waiting_question") {
        const questionId = Date.now().toString();
        questions.set(questionId, { userId, chatId, question: text });

        // Adminga savol yuborish
        await sendMessage(ADMIN_CHAT_ID, {
            text:
                `📝 Yangi anonim savol keldi:\n\n` +
                `❓ Savol: ${text}\n\n` +
                `🕐 Vaqt: ${new Date().toLocaleString("uz-UZ")}\n` +
                `🆔 Savol ID: ${questionId}`,
            reply_markup: {
                inline_keyboard: [
                    [
                        {
                            text: "💬 Javob berish",
                            callback_data: `answer_${questionId}`,
                        },
                    ],
                ],
            },
        });

        // Foydalanuvchiga tasdiqlash
        await sendMessage(chatId, {
            text:
                "✅ Sizning savolingiz muvaffaqiyatli yuborildi!\n\n" +
                "🎯 Suhrob Abdurazzoqov sizning savolingizga tez orada javob qaytaradi.\n\n" +
                "Javobni shu botda olasiz.",
            reply_markup: {
                keyboard: [
                    [{ text: "❓ Boshqa savol berish" }],
                    [{ text: "📋 Yordam" }],
                ],
                resize_keyboard: true,
            },
        });

        users.set(userId, { chatId, state: "question_sent" });
    }
}

async function handleAdminMessage(message) {
    const text = message.text;

    if (text.startsWith("/javob_")) {
        const questionId = text.replace("/javob_", "").split(" ")[0];
        const answer = text.replace(`/javob_${questionId} `, "");

        await sendAnswer(questionId, answer);
    } else if (text.startsWith("/answer_")) {
        // Callback query dan kelgan javob
        const parts = text.split(" ");
        const questionId = parts[0].replace("/answer_", "");
        const answer = parts.slice(1).join(" ");

        await sendAnswer(questionId, answer);
    }
}

async function handleCallbackQuery(callbackQuery) {
    const data = callbackQuery.data;
    const chatId = callbackQuery.message.chat.id;
    const messageId = callbackQuery.message.message_id;

    if (data.startsWith("answer_")) {
        const questionId = data.replace("answer_", "");
        const question = questions.get(questionId);

        if (question) {
            await sendMessage(chatId, {
                text:
                    `📝 Javob yozyapsiz:\n\n` +
                    `❓ Savol: ${question.question}\n\n` +
                    `Javobingizni quyidagi formatda yozing:\n` +
                    `/answer_${questionId} sizning javobingiz`,
            });
        }
    }

    // Callback query ni acknowledge qilish
    await axios.post(`${BOT_URL}/answerCallbackQuery`, {
        callback_query_id: callbackQuery.id,
    });
}

async function sendAnswer(questionId, answer) {
    const question = questions.get(questionId);

    if (!question) {
        await sendMessage(ADMIN_CHAT_ID, {
            text: "❌ Savol topilmadi yoki allaqachon javob berilgan.",
        });
        return;
    }

    // Foydalanuvchiga javob yuborish
    await sendMessage(question.chatId, {
        text:
            `📩 Sizning savolingizga javob keldi:\n\n` +
            `❓ Sizning savol: ${question.question}\n\n` +
            `💬 Javob: ${answer}\n\n` +
            `✍️ Javob berdi: Suhrob Abdurazzoqov`,
        reply_markup: {
            keyboard: [
                [{ text: "❓ Boshqa savol berish" }],
                [{ text: "📋 Yordam" }],
            ],
            resize_keyboard: true,
        },
    });

    // Adminiga tasdiqlash
    await sendMessage(ADMIN_CHAT_ID, {
        text:
            `✅ Javob muvaffaqiyatli yuborildi!\n\n` +
            `📝 Savol: ${question.question}\n` +
            `💬 Javob: ${answer}`,
    });

    // Savolni o'chirish
    questions.delete(questionId);
}

async function sendMessage(chatId, options) {
    try {
        await axios.post(`${BOT_URL}/sendMessage`, {
            chat_id: chatId,
            ...options,
        });
    } catch (error) {
        console.error(
            "Xabar yuborishda xatolik:",
            error.response?.data || error.message
        );
    }
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

// Admin chat ID ni olish uchun helper funksiya
async function getAdminChatId() {
    try {
        const response = await axios.get(`${BOT_URL}/getUpdates`);
        const updates = response.data.result;

        if (updates.length > 0) {
            const lastUpdate = updates[updates.length - 1];
            if (lastUpdate.message) {
                console.log("Sizning Chat ID:", lastUpdate.message.chat.id);
            }
        }
    } catch (error) {
        console.error("Chat ID olishda xatolik:", error);
    }
}

// Bot ishga tushirish
startBot();
