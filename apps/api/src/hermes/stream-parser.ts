// =============================================================================
// stream-parser.ts - reads Hermes' live event stream.
// Hermes sends its progress as Server-Sent Events: text blocks separated by a
// blank line, each with a "data: {json}" line. The text arrives in pieces of
// any size, so this keeps the unfinished part until the rest arrives.
// =============================================================================

/** Incremental Server-Sent Events parser: feed it text chunks, get back the JSON `data:` payloads. */
export class StreamParser {
  // Text received but not yet ended by a blank line.
  private buffer = '';

  /** Adds a piece of text and returns every complete event found so far. */
  push(chunk: string): unknown[] {
    this.buffer += chunk.replace(/\r\n/g, '\n');
    const out: unknown[] = [];
    let end: number;
    // A blank line ("\n\n") ends one event.
    while ((end = this.buffer.indexOf('\n\n')) >= 0) {
      const frame = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 2);
      // Join the "data:" lines of this event into one JSON text.
      const data = frame
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).replace(/^ /, ''))
        .join('\n');
      if (!data) continue; // comments / keep-alives
      try {
        out.push(JSON.parse(data));
      } catch {
        // ignore frames that are not JSON
      }
    }
    return out;
  }
}
