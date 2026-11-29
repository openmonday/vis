// The Session record shared by the adapters, and later by validation and the skill.
// { id, date, app, messages: [{ role, text, timestamp, model }], svgs: [{ name, markup }], models: [id] }
// model: the model ID that produced the message if it is an answer (assistant), otherwise null.
// A model switch is a change between the model of one answer and the next.
// models: the distinct model IDs that produced an answer in the session, in first-appearance order.

export function makeSession({ id, date, app, messages, svgs, models }) {
  return { id, date, app, messages, svgs, models };
}
