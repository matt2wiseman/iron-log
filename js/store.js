// Storage layer. The only module that touches localStorage.
// Values live under the "ironlog:" prefix as JSON.

const PREFIX = "ironlog:";

export const store = {
  async get(key, fallback){
    try{
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    }catch{ return fallback; }
  },
  async set(key, value){
    try{ localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch{}
  },
};
