# Presenting CareFlow

## Project abstract

CareFlow is a web application for demonstrating hospital appointment and queue management in Kakinada. Patients choose a hospital, purpose and available time, then receive a unique token. Staff check people in and manage one queue per service, department and date. MongoDB transactions protect the last available seat and preserve booking history when a patient changes times. Socket.IO prompts the patient's screen to refresh as the queue moves. Administrators manage schedules, assignments and activity records. The directory uses verified locations. All appointments are simulations.

## Explain the architecture in simple English

Think of a booking desk. **React** is the form a patient fills in. **Express**, running on **Node.js**, is the receptionist. It checks who is signed in and whether the requested slot is open. **MongoDB** keeps the official records. **Mongoose** gives those records a structure and helps save related changes together. **Socket.IO** works like a bell that tells a patient's screen to request an update.

For example, two people tap Confirm when one place remains. The server tries to reserve that place for both. One transaction finishes first. The other request checks the updated capacity and gets a choice of other times. Only the successful patient receives a token.

## Two-minute demo

Before presenting, sign in as a patient, staff member and administrator in separate browser profiles. Have a future time available today at Apollo Hospitals. Use invented names. For a visible change in people ahead, check in another sample patient with an earlier scheduled time first.

| Time | What to show and say |
| --- | --- |
| 0–15 s | Open the homepage. “CareFlow helps patients choose a visit time and see their place in the queue. These are real locations with simulated appointments.” |
| 15–35 s | Search for Apollo, click Book, choose General consultation and continue. “The selected hospital decides which services appear. Times are checked against the server clock in India.” |
| 35–55 s | Choose a time, review and confirm. “One database transaction reserves the seat, increases the daily counter and saves my appointment. If any step fails, all three changes are undone.” |
| 55–70 s | Point at the token, refresh, and show the waiting message. “The code identifies the hospital, date and sequence. Refreshing retains my booking. I enter the active queue after check-in.” |
| 70–95 s | Switch to the staff window. Check in the patient. Show the patient's updated status, call the next patient and complete the visit. “The queue uses scheduled time and check-in order. The patient receives a private update.” |
| 95–110 s | Open the admin report, assignments and audit events. “Staff can access only assigned hospitals. Administrators can review changes and control schedules.” |
| 110–120 s | Return to the patient's history. “CareFlow keeps a record of the visit. A hospital partnership and security review would be needed before using it with real patients.” |

## Ten viva questions

1. **What does MERN stand for?** MongoDB, Express, React and Node.js.
2. **Why do we need a backend?** A patient could change browser code. The server independently checks identity, roles, times and capacity.
3. **Why a replica set?** MongoDB needs a replica set or sharded cluster for a multi-document transaction.
4. **How do you avoid duplicate tokens?** An atomic counter belongs to one hospital and appointment day. A unique database index also protects the full token.
5. **What is idempotency?** Retrying the same booking with the same key returns the first booking without consuming another seat.
6. **Why store UTC and display IST?** UTC identifies one instant. IST defines the local appointment day and what the patient sees.
7. **Why can 9 AM be disabled today and available tomorrow?** The server compares the full selected date and time against its current clock and checks the schedule and remaining capacity.
8. **Why is token number different from queue position?** A patient may cancel, have another service or arrive later. Only eligible checked-in patients and the active consultation count.
9. **How do live updates protect privacy?** The server sends an empty refresh signal to authorized patient rooms. The API returns only the signed-in patient's appointment.
10. **What if rescheduling fails?** The transaction rolls back the replacement and the original appointment keeps its slot and token.
