# Day

A timeline of one day: hold an empty time to start an event (15 minutes initially), drag to set its length, and release to name it; drag an existing event to change its time. Events are ordinary NextTodo tasks shown by day, with timed ones on a 24-hour timeline and untimed or multi-day ones in an "All day" strip.

## How to use

 Once installed, there is a page "Day", showing today by default. Each time the page opens, the timeline scrolls to the current time: when there is enough room below, the current time sits about a third of the way down the screen; when the day ends sooner, the page simply stops at its real end, without extra blank space, showing more of the earlier hours instead. If the current time is inside folded routine hours, it scrolls to the nearest visible time. The day switcher, add button and menu share a top row fixed completely to the top, so the row does not move at all while the timeline scrolls. The date in the middle is itself the button to go back to today. The "+" button sits to the right of the date and just left of the menu button, and opens the "Add event" sheet directly from the bottom. You can also press and hold an empty spot on the timeline for 0.25 seconds: a translucent selection and a hint appear under your finger. Keep dragging up or down to adjust the end time, and the time gutter on the left shows both the start and end times. Release to open the same sheet; a short tap, or moving before 0.25 seconds is up, adds nothing. Give the event a title and confirm. Start and end times are collapsed by default; click the clock button beside the paperclip at the bottom left of the sheet to expand and adjust them. A start time is required, but the end time is optional: leave it empty to save just that one moment (no end or duration), shown as a compact single-time card. Use the paperclip button at the bottom left of the Add event sheet to add attachments: choose "Camera" to take a photo, "Photos" to pick an image, or "Files" to pick a file. Selected attachments are listed in the sheet and can be removed one by one; confirming saves them with the task. Tap an existing event to open it in NextTodo's own details. Hold the middle of an event for 0.25 seconds, then drag up or down to move it; the time gutter shows its current start time while you drag. Press and hold the top edge for 0.25 seconds, then drag to change the start time; press and hold the bottom edge for 0.25 seconds, then drag to change the end time. While an edge is held, the time gutter shows the exact start and end times. All time changes snap in quarter-hour steps. The arrows above move to the previous or next day. When you are not on today, click the date in the middle to return to today.

Tasks with no time or spanning several days show in "All day": same-day ones open here to change their time, multi-day ones open in NextTodo's own detail. Finished events are dimmed and struck through.

Events that share a time sit side by side and split the width evenly; an event that is alone at its time takes the full width.

Pinch outward or inward with two fingers on the timeline to zoom its vertical scale. Hour labels still mark each hour; only the height of each hour on screen changes. Zooming out all the way returns to the default height. Zooming never changes any event's time.

The menu in the top-right corner sets your daily wake and sleep times. Tick "Fold routine hours" to fold every routine period with no tasks. If there are tasks in the morning routine hours before waking, only the time before the earliest task starts stays folded; if there are tasks in the evening routine hours after sleep, only the time after the latest task ends stays folded. A note below the time grid names the folded ranges. Untick it to restore the full 24 hours.

## Permissions

- Read (`read`): reads tasks to place them on the day by date and time.
- Write (`write`): adds, changes and deletes the events of the day.
- Attachments (`attach`): adds photos, images and files to tasks.
