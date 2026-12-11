import { describe, it, expect, vi } from 'vitest';
import { createSseParser } from './sseParser';

describe('createSseParser', () => {
    it('ghép các mảnh bị cắt ngang và giữ đúng thứ tự', () => {
        const onEvent = vi.fn();
        const parse = createSseParser(onEvent);

        parse('event: meta\ndata: {"conversationId":"c1"}\n\nevent: del');
        parse('ta\ndata: {"text":"Xin ');
        expect(onEvent).toHaveBeenCalledTimes(1);
        parse('chào"}\n\n');

        expect(onEvent.mock.calls).toEqual([
            ['meta', { conversationId: 'c1' }],
            ['delta', { text: 'Xin chào' }],
        ]);
    });

    it('chấp nhận CRLF và bỏ qua khối không có data', () => {
        const onEvent = vi.fn();
        createSseParser(onEvent)(': ping\r\n\r\nevent: done\r\ndata: {"messageId":3}\r\n\r\n');
        expect(onEvent.mock.calls).toEqual([['done', { messageId: 3 }]]);
    });
});
