const POST_OFFICE_API = "https://api.postalpincode.in/pincode";

type PostOffice = { District?: string; State?: string };
type PincodeApiResponse = { Status?: string; PostOffice?: PostOffice[] | null };

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const pincode = searchParams.get("pincode") ?? "";
  if (!/^\d{6}$/.test(pincode)) {
    return Response.json({ error: "Enter a valid 6-digit PIN code." }, { status: 400 });
  }

  try {
    const res = await fetch(`${POST_OFFICE_API}/${pincode}`);
    if (!res.ok) {
      return Response.json({ error: "Couldn't look up this PIN code." }, { status: 502 });
    }
    const [body] = (await res.json().catch(() => [])) as PincodeApiResponse[];
    const postOffice = body?.PostOffice?.[0];
    if (body?.Status !== "Success" || !postOffice?.District || !postOffice?.State) {
      return Response.json({ error: "We couldn't find a city and state for this PIN code." }, { status: 404 });
    }
    return Response.json({ city: postOffice.District, state: postOffice.State });
  } catch {
    return Response.json({ error: "Couldn't look up this PIN code." }, { status: 502 });
  }
}
