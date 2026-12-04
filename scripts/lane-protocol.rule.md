# A branch with older queue code does not wait in line

`laneProtocol` in `scripts/machine-lock.mjs`, held by `scripts/machine-lock.test.mjs`. A queue change that older code cannot share the lock folder with raises `laneProtocol`; review holds that.
