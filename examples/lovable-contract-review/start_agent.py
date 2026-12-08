import asyncio
from rocketride import RocketRideClient

async def main():
    async with RocketRideClient() as client:
        # ttl=0 turns off the idle timeout. Without it the agent stops after
        # 15 minutes with no uploads, and every upload after that fails.
        task = await client.use(filepath="contract-review.pipe", ttl=0)
        status = await client.get_task_status(task["token"])
        print("token:", task["token"])
        print("pk_ key:", [note["auth-key"] for note in status["notes"] if "auth-key" in note][0])

asyncio.run(main())
