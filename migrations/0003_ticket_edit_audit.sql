DROP TRIGGER IF EXISTS ticket_changed;
CREATE TRIGGER ticket_changed AFTER UPDATE ON tickets BEGIN
  INSERT INTO ticket_events(ticket_id,actor_id,action,before_json,after_json,reason,created_at)
  VALUES(NEW.id,NEW.last_actor_id,
    CASE
      WHEN OLD.status='closed' AND NEW.status='open' THEN 'reopened'
      WHEN NEW.status='closed' AND OLD.status<>'closed' THEN 'closed'
      WHEN OLD.status<>NEW.status THEN 'status_changed'
      WHEN NEW.assignee_id IS NOT OLD.assignee_id THEN 'assigned'
      WHEN NEW.title<>OLD.title OR NEW.description<>OLD.description THEN 'edited'
      ELSE 'priority_changed'
    END,
    json_object('status',OLD.status,'priority',OLD.priority,'assignee_id',OLD.assignee_id),
    json_object('status',NEW.status,'priority',NEW.priority,'assignee_id',NEW.assignee_id),
    NEW.change_reason,NEW.updated_at);
END;
