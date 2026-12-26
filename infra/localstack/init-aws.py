import json
import os
import subprocess


def aws_json(*arguments):
    """Ejecuta awslocal y devuelve su respuesta JSON; los errores detienen el hook."""
    result = subprocess.run(
        [
            "awslocal",
            "--endpoint-url", "http://localhost:4566",
            "--region", os.environ["AWS_DEFAULT_REGION"],
            "--output", "json",
            *arguments,
        ],
        check=True,
        stdout=subprocess.PIPE,
        text=True,
    )
    return json.loads(result.stdout) if result.stdout.strip() else {}


def main():
    """Garantiza que el bucket y la cola existan al arrancar LocalStack."""
    bucket = os.environ["S3_BUCKET"]
    queue_name = os.environ["SQS_QUEUE_NAME"]
    region = os.environ["AWS_DEFAULT_REGION"]

    # Comprueba los buckets existentes antes de intentar crear el nuestro.
    buckets = aws_json("s3api", "list-buckets").get("Buckets", [])
    if not any(item["Name"] == bucket for item in buckets):
        arguments = ["s3api", "create-bucket", "--bucket", bucket]
        if region != "us-east-1":
            arguments += [
                "--create-bucket-configuration",
                json.dumps({"LocationConstraint": region}),
            ]
        aws_json(*arguments)

    # Sin atributos adicionales, create-queue devuelve la cola si ya existe.
    aws_json("sqs", "create-queue", "--queue-name", queue_name)

    print(f"Bucket S3 listo: {bucket}", flush=True)
    print(f"Cola SQS lista: {queue_name}", flush=True)


# LocalStack 3.8.1 ejecuta este archivo directamente como hook.
main()