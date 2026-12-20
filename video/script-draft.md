# Sangram demo — narration draft (before humanizer)

## 1. Cold open
It's eleven forty at night in Delhi. Seven degrees. Outside Old Delhi station, a man is asleep on the pavement. No blanket.

## 2. The gap
On the night of eighteen December, Delhi's shelters had nearly ten thousand empty beds. Last winter, one NGO counted four hundred and seventy-four homeless people who died on the street in fifty-six days. The beds exist. The rescue vans exist. What's missing is the link between the person who walks past and the people who can help.

## 3. The passer-by
That link is Sangram. You open it, and it asks one thing. Koi thand mein bahar hai? Someone out in the cold? It already has your location. You tap how many people, what you noticed, and you can add a photo of the spot. Send. In a few seconds you know the nearest shelter that fits, how many beds it had free last night, and the caretaker's number. If the person isn't responding, Sangram doesn't show you a map first. It shows you one button. Call 112.

## 4. Behind the tap
Behind that tap, AWS Step Functions opens a case. It asks the caretakers of the two nearest shelters first. If nobody takes it in eight minutes, it asks volunteers who cover that area. Then DUSIB's rescue vans. Reports about a woman or children never go to volunteers.

## 5. The responder
The caretaker gets a one-time link. One tap, and the case is theirs. Nobody else is sent. Now they see the photo, with every face blurred by Amazon Rekognition before anyone could look at it. When they're done, they say what happened. And the person who reported it sees it too: a caretaker is on the way.

## 6. The control room
In the control room, every report glows on the map like a streetlamp and fades as it goes cold. Places where people sleep night after night stay marked, so the vans know where to look.

## 7. How it's built
It runs on Lambda, API Gateway, Step Functions, DynamoDB, Cognito, Amazon Location, Rekognition and Amplify, in Mumbai. Every word on screen is a fixed, reviewed template. No model writes safety advice.

## 8. Close
Sangram. If you see someone out in the cold tonight, send their location.
