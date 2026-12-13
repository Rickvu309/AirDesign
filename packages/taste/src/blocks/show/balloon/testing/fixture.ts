import type { Fixture } from "../../../../testing/fixture.js"

export const balloon = {
  sample: { text: "Anh đến muộn rồi. Em đợi lâu chưa?", style: "speech", tail: [900, 900] },
  fixtureVariants: {
    shout: { text: "Đứng lại!", style: "shout", tail: [-300, 900] },
    thought: { text: "Liệu cô ấy có nhớ mình không?", style: "thought", tail: [900, 900] },
    narration: { text: "Mỗi năm, vào đêm này…", style: "narration" },
    whisper: { text: "Suỵt, nhỏ thôi. Họ đang ngủ.", style: "whisper", tail: [-300, -300] },
    radio: { text: "Alo? Nghe rõ không?", style: "radio", tail: [900, -300] },
    pair: { text: "Khoan đã.", then: "Em quên cái này.", style: "speech", tail: [-300, -300] },
  },
} satisfies Fixture
