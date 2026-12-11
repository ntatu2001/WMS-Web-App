// Parser Server-Sent Events: nhận từng mảnh chữ (có thể cắt ngang dòng), gọi onEvent(tên, dữ liệu JSON).
export function createSseParser(onEvent) {
    let buffer = '';

    return (chunk) => {
        buffer += chunk;
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop();

        for (const block of blocks) {
            let event = 'message';
            const data = [];
            for (const line of block.split(/\r?\n/)) {
                if (line.startsWith('event:')) {
                    event = line.slice(6).trim();
                } else if (line.startsWith('data:')) {
                    data.push(line.slice(5).replace(/^ /, ''));
                }
            }
            if (data.length > 0) {
                onEvent(event, JSON.parse(data.join('\n')));
            }
        }
    };
}
