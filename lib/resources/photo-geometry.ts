export type Size={width:number;height:number};
export type Point={x:number;y:number};
export type PhotoPose=Point&{scale:number;rotation:number;fit:boolean};
export const initialPhotoPose:PhotoPose={x:0,y:0,scale:1,rotation:0,fit:true};
export const quarterTurn=(turn:number)=>((turn%360)+360)%360;
export function rotatedSize(image:Size,rotation:number):Size{
 return quarterTurn(rotation)%180===90?{width:image.height,height:image.width}:image;
}
export function fitScale(image:Size,stage:Size,rotation=0){
 const size=rotatedSize(image,rotation);
 if(size.width<=0||size.height<=0||stage.width<=0||stage.height<=0)return 1;
 const inset=Math.min(24,stage.width*.08,stage.height*.08);
 return Math.min(1,Math.max(1,stage.width-2*inset)/size.width,Math.max(1,stage.height-2*inset)/size.height);
}
export function clampPose(pose:PhotoPose,image:Size,stage:Size):PhotoPose{
 const rotation=quarterTurn(pose.rotation),minimum=fitScale(image,stage,rotation);
 const scale=pose.fit?minimum:Math.min(4,Math.max(minimum,pose.scale));
 const bounds=rotatedSize(image,rotation),x=Math.max(0,(bounds.width*scale-stage.width)/2),y=Math.max(0,(bounds.height*scale-stage.height)/2);
 return {rotation,scale,fit:pose.fit,x:Math.max(-x,Math.min(x,pose.x)),y:Math.max(-y,Math.min(y,pose.y))};
}
export function fitPhoto(pose:PhotoPose,image:Size,stage:Size):PhotoPose{
 return clampPose({...pose,x:0,y:0,fit:true},image,stage);
}
export function zoomPhoto(pose:PhotoPose,image:Size,stage:Size,scale:number,anchor:Point={x:0,y:0},destination:Point=anchor):PhotoPose{
 const minimum=fitScale(image,stage,pose.rotation),next=Math.max(minimum,Math.min(4,scale)),ratio=next/pose.scale;
 return clampPose({...pose,scale:next,fit:Math.abs(next-minimum)<1e-8,x:destination.x-(anchor.x-pose.x)*ratio,y:destination.y-(anchor.y-pose.y)*ratio},image,stage);
}
export function rotatePhoto(pose:PhotoPose,image:Size,stage:Size,turn:number):PhotoPose{
 // Rotate the content and the pan vector in the same coordinate system.
 const radians=turn*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
 return clampPose({...pose,rotation:pose.rotation+turn,x:pose.x*cos-pose.y*sin,y:pose.x*sin+pose.y*cos},image,stage);
}
export function canPan(pose:PhotoPose,image:Size,stage:Size){
 const size=rotatedSize(image,pose.rotation);
 return size.width*pose.scale>stage.width+.5||size.height*pose.scale>stage.height+.5;
}
