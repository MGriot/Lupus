// A steady clock. Browsers slow the timers of a covered window down to one a minute, but not those of a worker:
// without this the other devices would wait whenever the host's window is behind another one.
setInterval(() => postMessage(0), 250);
