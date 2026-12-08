# A branch with older queue code does not wait in line

`laneProtocol` in `tooling/check/machine-lock.mjs`, held by `tooling/check/machine-lock.test.mjs`. A queue change that older code cannot share the lock folder with raises `laneProtocol`; review holds that.
