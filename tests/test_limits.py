from letterwell.limits import SlidingWindowLimiter


def test_expires_requests_at_exact_window_boundary():
    now = [100.0]
    limit = SlidingWindowLimiter(2, 60, 10, clock=lambda: now[0])
    assert limit.check("alice") == 0
    now[0] = 110
    assert limit.check("alice") == 0
    assert limit.check("alice") == 50
    assert limit.check("bob") == 0
    now[0] = 160
    assert limit.check("alice") == 0
    assert limit.check("alice") == 10


def test_full_client_table_refuses_new_clients_without_resetting_existing_limits():
    now = [0.0]
    limit = SlidingWindowLimiter(1, 60, 2, clock=lambda: now[0])
    assert limit.check("one") == limit.check("two") == 0
    assert limit.check("three") == 60
    assert limit.check("one") == 60
    now[0] = 60
    assert limit.check("three") == 0
