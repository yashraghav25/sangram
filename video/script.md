# Sangram demo — narration (voice: Amazon Polly, Arjun, en-IN generative)

## 1. Cold open
It's eleven forty at night in Delhi, and it's seven degrees. Outside Old Delhi station, a man is asleep on the pavement without a blanket.

## 2. The gap
On the night of eighteen December, Delhi's shelters had nearly ten thousand empty beds. Last winter, one NGO counted four hundred and seventy-four homeless people who died on the street in fifty-six days. The beds and the rescue vans are already there. What's missing is a link between the person who walks past and the people who can help.

## 3. The passer-by
That link is Sangram. You open it and it asks one thing. कोई ठंड में बाहर है? Someone out in the cold? It already knows where you are, so you tap how many people, what you noticed, and add a photo of the spot if you like. Then send. In a few seconds you know the nearest shelter that fits, how many beds it had free last night, and the caretaker's number. If the person isn't responding, the first thing on your screen is a button to call 112.

## 4. Behind the tap
That tap starts a case in AWS Step Functions. It asks the caretakers of the two nearest shelters first. If nobody takes it in eight minutes, it asks volunteers who cover that area, and then DUSIB's rescue vans. Reports about a woman or children never go to volunteers.

## 5. The responder
The caretaker gets a one-time link. One tap and the case is theirs, and nobody else is sent. Now they can see the photo, with every face blurred by Amazon Rekognition before anyone could look at it. When they're done, they say what happened, and the person who reported it sees that a caretaker is on the way.

## 6. The control room
In the control room, each report glows on the map like a streetlamp and fades as it goes cold. Places where people sleep night after night stay marked, so the vans know where to look.

## 7. How it's built
It runs on Lambda, API Gateway, Step Functions, DynamoDB, Cognito, Amazon Location, Rekognition and Amplify, in Mumbai. Every word on screen comes from a fixed template that a person reviewed. No model writes safety advice.

## 8. Close
Sangram. If you see someone out in the cold tonight, send their location.
