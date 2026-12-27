'use strict';
/** Nhật ký hoạt động (audit log): ai, lúc nào, làm gì, trước/sau, lý do. */
const clock = require('../clock');
const db = require('../db');
const { cur, user } = require('../context');
const { dumps } = require('../py');

exports.log = (action, entity = null, entityId = null, { before = null, after = null, reason = null, actor = null } = {}) => {
  actor = actor ?? user();
  db.insert('audit_logs', {
    actor_id: actor?.id ?? null, actor_role: actor ? actor.role : 'SYSTEM', action, entity,
    entity_id: entityId === null ? null : String(entityId),
    before_json: before === null ? null : dumps(before), after_json: after === null ? null : dumps(after),
    reason, ip: cur()?.ip ?? null, at: clock.nowDb(),
  });
};
