const DAY = 24 * 60 * 60 * 1000;

function startOfDay(time) {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// Groups chats (already newest first) by the day of their latest activity: Today, Yesterday, Earlier.
export function groupByDay(chats, now = Date.now()) {
  const today = startOfDay(now);
  const groups = [
    { label: "Today", chats: [] },
    { label: "Yesterday", chats: [] },
    { label: "Earlier", chats: [] },
  ];
  for (const chat of chats) {
    if (chat.updatedAt >= today) groups[0].chats.push(chat);
    else if (chat.updatedAt >= today - DAY) groups[1].chats.push(chat);
    else groups[2].chats.push(chat);
  }
  return groups.filter((g) => g.chats.length > 0);
}

export function shortId(id) {
  return id.length > 12 ? `${id.slice(0, 4)}…${id.slice(-4)}` : id;
}

export function clockTime(time) {
  return new Date(time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function prettyJson(text) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text ?? "";
  }
}
