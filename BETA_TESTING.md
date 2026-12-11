# Totes4Hire beta testing guide

Thanks for helping test Totes4Hire. This takes about 15 minutes. You'll play both sides: someone who needs an item delivered, and a driver.

No real money changes hands in the beta. Please don't post real home addresses; a town name and a landmark like "Post Office" is fine.

If anything breaks, looks wrong, or confuses you, press the **Feedback** button in the bottom-left corner of any page and tell us what happened.

## Part 1: Request a delivery

1. Open the beta link and press **Sign Up**. Use any email you can remember and a password with at least 8 characters, including a letter and a number.
2. Press **I Need a Delivery** (or **Post a Request**).
3. Describe an item, for example "Box of books".
4. For pickup, enter a Nevada town (for example "Tonopah, NV") and a landmark.
5. For drop-off, enter a different town on a common route (for example "Ely, NV").
6. Submit. You should land on **My Totes** and see your request as "Waiting for a driver".

## Part 2: Become a driver

Use a second browser, a private window, or a phone so you can be logged in as a different person.

1. Sign up with a different email.
2. Press **Become a Driver** and fill in the three steps: home town, the kinds of items you'll carry, one vehicle, and one payment handle (anything like `@test`). Tick the Terms box and press **Complete Registration**.
3. On the Driver Dashboard, press **Route Settings** and add a route that passes near the request from Part 1 (for example "Tonopah, NV" to "Ely, NV"). Close the dialog and reload the page.
4. Under **Available**, you should see the request. Press **Accept**, tick the Terms box, and confirm.
5. Open the **Active** tab. Try **Message requester**, then **Picked up**, then **Verify Delivery** (add any photo and the recipient's name).

## Part 3: Finish as the requester

1. Back in the first window, open **My Totes**.
2. You should see the driver's name and your message thread. Reply to the driver.
3. Once it says "Delivered", press **I got it**.

## Also worth trying

- **Browse Requests** and **Browse Drivers** maps. On the requests map, try **Show as list**.
- Using the site with only a keyboard (Tab, Shift+Tab, Enter, Space, Escape).
- A screen reader (VoiceOver on iPhone or Mac, TalkBack on Android, NVDA on Windows).
- Dark mode (moon icon at the top).
- **Report a problem** on a tote to open a dispute.

## What to tell us

- What you were trying to do
- What you expected to happen
- What actually happened (a screenshot helps)
- Your device and browser (for example "iPhone 14, Safari")

## Test simulation (admins)

At the top of the admin dashboard, press **Run test simulation**. It creates
4 test customers and 12 test drivers (password `BetaTest2026`, listed on screen) and 40 trips at
every stage: open, accepted, picked up, on the way, delivered, confirmed with ratings, and cancelled,
with chat messages and driver earnings history. Sign in as any of them to see the app from their side,
or keep moving the open trips along yourself. Press it again to reset, or **Remove test data** to clear it.

## Matching drivers and requests

- **Drivers:** the Driver Dashboard opens on **Matches**: open requests that fit your route, with the extra miles,
  the pay (offered or suggested), what's left after gas, and a map of your route with the stop. Press **Accept** to take one.
- **Customers:** each open request on **My Totes** shows how many drivers already drive that way, who they are,
  a suggested price range, and a map of their routes. Once a driver accepts, it shows your driver's route.
- **Admins:** the **Matches** tab lists every open request with its best drivers and the money on both sides.

## Profiles, previews and the routes map

- **View as:** after running the test simulation, press **View as** next to any test account to see exactly what that
  driver or customer sees. A yellow banner at the top takes you back to admin.
- **Profiles:** tap a driver or customer's name or photo to see their picture, reviews, vehicle and the routes they drive.
  Locations stay approximate (town level) until a tote is accepted.
- **Drivers on the Road** (menu): a map of drivers driving now, online, or planning trips, with where they're headed.
  Pick your town to see who could come through and roughly when.
