"""Delete everything a capture run created on the live stack, by case id.
    uvx --with boto3 python video/cleanup.py CASE_ID [CASE_ID ...]
"""

import sys

import boto3
from boto3.dynamodb.conditions import Attr

s = boto3.Session(profile_name="personal", region_name="ap-south-1")
table = s.resource("dynamodb").Table("sangram-ReportsTable-1TEYCBLW9IBWP")
sfn = s.client("stepfunctions")
s3 = s.client("s3")
cfn = s.client("cloudformation")
BUCKET = "sangram-photos-507939108140-ap-south-1"
machine = cfn.describe_stack_resource(StackName="sangram", LogicalResourceId="ResponderChain")["StackResourceDetail"][
    "PhysicalResourceId"
]


def scan(expr):
    items, kw = [], {"FilterExpression": expr}
    while True:
        page = table.scan(**kw)
        items += page["Items"]
        if "LastEvaluatedKey" not in page:
            return items
        kw["ExclusiveStartKey"] = page["LastEvaluatedKey"]


for case_id in sys.argv[1:]:
    hotspot = case_id.split("-")[0]
    try:
        sfn.stop_execution(executionArn=machine.replace(":stateMachine:", ":execution:") + f":{case_id}", cause="demo cleanup")
    except sfn.exceptions.ExecutionDoesNotExist:
        pass
    except Exception as e:  # already finished
        print("stop:", type(e).__name__)
    items = scan(Attr("case_id").eq(case_id) | Attr("hotspot_id").eq(hotspot) | Attr("sk").eq(f"HOTSPOT#{hotspot}"))
    photos = {i["photo_id"] for i in items if i.get("photo_id")}
    for i in items:
        table.delete_item(Key={"pk": i["pk"], "sk": i["sk"]})
    for p in photos:
        for key in (f"incoming/{p}.jpg", f"blurred/{p}.jpg"):
            s3.delete_object(Bucket=BUCKET, Key=key)
    print(case_id, "deleted", len(items), "items,", len(photos), "photos")

print("left in table:", table.scan(Select="COUNT")["Count"])
