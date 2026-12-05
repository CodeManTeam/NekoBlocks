onStart(() => {
physics2SetGravity(12,12);
physics2SetBoundary("not_bound");
physics2EnableForce("true");
physics2SetActorAs("attend_physics_world");
physics2ForbidBumpWith("__edge","false");
physics2AllowRotate("true");
physics2SetResilience(12);
physics2SetRoughness(12);
physics2SetSpeed(12,12);
wait(physics2GetProperty("__self","speed"));
physics2SetMass(12);
physics2SetTexture("hard");
physics2SetFlexibility(12);
physics2SetForce(12,12);
physics2SetForceInTime(12,12,12);
});
