import boto3

try:
    # Verify Python authentication
    sts = boto3.client("sts", region_name="ap-south-1")
    identity = sts.get_caller_identity()

    print("Python AWS authentication: SUCCESS")

    # Connect to DynamoDB
    dynamodb = boto3.resource(
        "dynamodb",
        region_name="ap-south-1"
    )

    # Check Users
    users = dynamodb.Table("Users")
    users.load()
    print("Users table:", users.table_status)

    # Check Resumes
    resumes = dynamodb.Table("Resumes")
    resumes.load()
    print("Resumes table:", resumes.table_status)

    feedback = dynamodb.Table("Feedback")
    feedback.load()
    print("Feedback table:", feedback.table_status)

    print("\nDynamoDB connection successful!")

except Exception as e:
    print("Connection failed:", e)