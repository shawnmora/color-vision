# Test log

Device results for tests that must be run by hand. Newest first.

| Date | Test | Device and browser | Result | Notes |
| --- | --- | --- | --- | --- |
| 2026-12-02 | T2 (`#/test`) | Amy's Android phone, Chrome | **Passed:** 384/384 cases, largest difference 1, `highp`, 60.8 rendered frames/s | The phone uses a custom system font; the layout held up with it. |
| 2026-12-02 | T2 (`#/test`) | Shawn's Android phone, Chrome | **Passed:** 384/384 cases, largest difference 1, `highp`, 60.1 rendered frames/s | A difference of 1 is within the limit. Mobile GPUs round floats slightly differently from desktop. 60 fps is the screen's refresh cap, not a camera measurement. |
| 2026-12-02 | T2 (`#/test`) | Headless Chrome, SwiftShader (Rafaela's review) | Passed: 384/384, largest difference 0, `highp`, about 50 frames/s | Not a device result; recorded for comparison. |

T2 is closed on both family phones.
