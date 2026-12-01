export async function boundedBody(stream: ReadableStream<Uint8Array> | null) {
    if (!stream)
        return undefined;
    const reader = stream.getReader(), chunks: Uint8Array[] = [];
    let size = 0;
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done)
                break;
            size += value.byteLength;
            if (size > 256 * 1024) {
                await reader.cancel();
                throw new RangeError('Request too large.');
            }
            chunks.push(value);
        }
    }
    finally {
        reader.releaseLock();
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
        body.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return body.buffer;
}
